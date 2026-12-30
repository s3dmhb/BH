import { useState, useEffect, useMemo, useCallback } from 'react';
import { FamilyMember, FamilyStats } from '../types/family';
import { INITIAL_FAMILY_DATA } from '../data/initialFamilyData';
import {
  getMemberBirthYear,
  buildMemberOrderIndexMap,
  sortSiblingsOldestFirst
} from '../utils/exportHelpers';
import { sanitizeMarriageRecords } from '../utils/marriageHelpers';
import {
  db,
  OperationType,
  handleFirestoreError
} from '../lib/firebase';
import {
  collection,
  doc,
  setDoc,
  deleteDoc,
  deleteField,
  onSnapshot,
  writeBatch
} from 'firebase/firestore';

const STORAGE_KEY = 'albuhasson_family_tree_v2';
const VERSION_KEY = 'albuhasson_tree_version';
export const CURRENT_DATA_VERSION = '2026.2.3';

function sanitizeForFirestore(
  m: Partial<FamilyMember> & { id?: string },
  options?: { isUpdate?: boolean }
): Record<string, any> {
  const isUpdate = Boolean(options?.isUpdate);
  const result: Record<string, any> = {
    updatedAt: new Date().toISOString()
  };

  if (m.id !== undefined) result.id = String(m.id).slice(0, 128);
  if (m.full_name !== undefined) result.full_name = String(m.full_name || 'بدون اسم').slice(0, 200);
  if (m.gender !== undefined) result.gender = m.gender === 'female' ? 'female' : 'male';
  if (m.is_living !== undefined) result.is_living = Boolean(m.is_living);
  if (m.father_id !== undefined) result.father_id = m.father_id ? String(m.father_id).slice(0, 128) : null;
  if (m.generation !== undefined) result.generation = Number(m.generation) || 1;
  if (m.sort_order === null) {
    result.sort_order = null;
  } else if (typeof m.sort_order === 'number' && Number.isFinite(m.sort_order)) {
    result.sort_order = Math.max(0, Math.min(10000, Math.floor(m.sort_order)));
  }
  if (m.nickname !== undefined && m.nickname !== '') result.nickname = String(m.nickname).slice(0, 100);
  if (m.birth_date !== undefined && m.birth_date !== '') result.birth_date = String(m.birth_date).slice(0, 50);

  // Strict death_date persistence:
  // - When is_living === true OR death_date is cleared to empty during an update,
  //   explicitly remove `death_date` from the Firestore document using deleteField()
  //   (passes isValidFamilyMember because `!('death_date' in data)` is valid).
  const trimmedDeathDate =
    typeof m.death_date === 'string' ? m.death_date.trim().slice(0, 50) : '';
  if (m.is_living === true) {
    if (isUpdate) {
      result.death_date = deleteField();
    }
  } else if (trimmedDeathDate !== '') {
    result.death_date = trimmedDeathDate;
  } else if (isUpdate && 'death_date' in m) {
    result.death_date = deleteField();
  }

  if (m.branch !== undefined && m.branch !== '') result.branch = String(m.branch).slice(0, 100);
  if (m.sub_family !== undefined && m.sub_family !== '') result.sub_family = String(m.sub_family).slice(0, 100);
  if (m.spouse_info !== undefined && m.spouse_info !== '') result.spouse_info = String(m.spouse_info).slice(0, 500);
  if (m.marriages !== undefined) result.marriages = sanitizeMarriageRecords(m.marriages);
  if (m.mother_name !== undefined) result.mother_name = String(m.mother_name).trim().slice(0, 200);
  if (m.mother_id !== undefined) result.mother_id = m.mother_id ? String(m.mother_id).trim().slice(0, 128) : null;
  if (m.bio !== undefined && m.bio !== '') result.bio = String(m.bio).slice(0, 2000);
  if (m.avatar_url !== undefined) result.avatar_url = String(m.avatar_url).slice(0, 1000);
  if (m.children_summary !== undefined && m.children_summary !== '') result.children_summary = String(m.children_summary).slice(0, 1000);
  if (m.notes !== undefined && m.notes !== '') result.notes = String(m.notes).slice(0, 1000);

  return result;
}

export function useFamilyStorage() {
  const [members, setMembers] = useState<FamilyMember[]>(() => {
    try {
      const storedVersion = localStorage.getItem(VERSION_KEY);
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored && storedVersion === CURRENT_DATA_VERSION) {
        const parsed = JSON.parse(stored);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed;
        }
      }
    } catch (err) {
      console.error('Error loading initial data from localStorage', err);
    }
    return INITIAL_FAMILY_DATA;
  });

  const [isCloudConnected, setIsCloudConnected] = useState<boolean>(false);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'connecting' | 'connected' | 'offline' | 'error'>('connecting');
  const [isSeeding, setIsSeeding] = useState<boolean>(false);

  // Seed / Sync initial heritage tree to Firestore cloud database
  const seedDatabaseToCloud = useCallback(async () => {
    setIsSeeding(true);
    const path = 'members';
    try {
      const batch = writeBatch(db);
      INITIAL_FAMILY_DATA.forEach(m => {
        const docRef = doc(db, 'members', m.id);
        const payload = sanitizeForFirestore(m);
        batch.set(docRef, payload, { merge: true });
      });
      await batch.commit();
      setIsCloudConnected(true);
      setCloudSyncStatus('connected');
      return { success: true, count: INITIAL_FAMILY_DATA.length };
    } catch (err) {
      console.error('Failed to seed database to Firestore cloud:', err);
      handleFirestoreError(err, OperationType.WRITE, path);
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    } finally {
      setIsSeeding(false);
    }
  }, []);

  // Real-time Firestore onSnapshot listener
  useEffect(() => {
    const path = 'members';
    let hasAttemptedAutoSeed = false;

    const unsubscribe = onSnapshot(
      collection(db, path),
      (snapshot) => {
        if (!snapshot.empty) {
          const cloudMembers: FamilyMember[] = [];
          snapshot.forEach((docSnap) => {
            const data = docSnap.data();
            const isLiving = Boolean(data.is_living);
            const rawDeathDate =
              typeof data.death_date === 'string' ? data.death_date.trim() : '';
            cloudMembers.push({
              id: docSnap.id,
              full_name: data.full_name || '',
              nickname: data.nickname || '',
              gender: data.gender === 'female' ? 'female' : 'male',
              father_id: data.father_id || null,
              birth_date: data.birth_date || '',
              death_date: !isLiving && rawDeathDate ? rawDeathDate : undefined,
              is_living: isLiving,
              branch: data.branch || 'الفرع العام',
              sub_family: data.sub_family || undefined,
              sub_tags: Array.isArray(data.sub_tags) ? data.sub_tags : undefined,
              generation: Number(data.generation) || 1,
              sort_order:
                typeof data.sort_order === 'number' && Number.isFinite(data.sort_order)
                  ? data.sort_order
                  : undefined,
              spouse_info: data.spouse_info || undefined,
              marriages: Array.isArray(data.marriages) && data.marriages.length > 0
                ? sanitizeMarriageRecords(data.marriages)
                : undefined,
              mother_name: typeof data.mother_name === 'string' && data.mother_name.trim()
                ? data.mother_name.trim()
                : undefined,
              mother_id: typeof data.mother_id === 'string' && data.mother_id.trim()
                ? data.mother_id.trim()
                : undefined,
              bio: data.gender === 'male' ? (data.bio || undefined) : undefined,
              avatar_url: data.gender === 'male' ? (data.avatar_url || undefined) : undefined,
              children_summary: data.gender === 'female' ? (data.children_summary || undefined) : undefined,
              notes: data.gender === 'female' ? (data.notes || undefined) : undefined
            });
          });

          // Sort by generation ascending, then valid numeric birth year (undated preserved after dated)
          cloudMembers.sort((a, b) => {
            const genDiff = (a.generation || 1) - (b.generation || 1);
            if (genDiff !== 0) return genDiff;
            const ya = getMemberBirthYear(a);
            const yb = getMemberBirthYear(b);
            if (ya !== yb) return ya - yb;
            return a.id.localeCompare(b.id, undefined, { numeric: true });
          });

          setMembers(cloudMembers);
          setIsCloudConnected(true);
          setCloudSyncStatus('connected');

          try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(cloudMembers));
            localStorage.setItem(VERSION_KEY, CURRENT_DATA_VERSION);
          } catch {
            // Ignore storage quota
          }
        } else {
          // If Firestore is empty, auto-seed heritage records to Firestore once
          setIsCloudConnected(true);
          setCloudSyncStatus('connected');
          if (!hasAttemptedAutoSeed) {
            hasAttemptedAutoSeed = true;
            seedDatabaseToCloud().catch(err => {
              console.warn('Auto-seed to cloud failed:', err);
            });
          }
        }
      },
      (error) => {
        console.error('Firestore listener error:', error);
        setCloudSyncStatus('error');
        try {
          handleFirestoreError(error, OperationType.LIST, path);
        } catch {
          // Handled
        }
      }
    );

    return () => unsubscribe();
  }, [seedDatabaseToCloud]);

  // Save to local storage as fallback cache
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(members));
      localStorage.setItem(VERSION_KEY, CURRENT_DATA_VERSION);
    } catch (err) {
      console.error('Failed to save to localStorage', err);
    }
  }, [members]);

  // Derived member lookup map for O(1) relationships
  const memberMap = useMemo(() => {
    const map = new Map<string, FamilyMember>();
    members.forEach(m => map.set(m.id, m));
    return map;
  }, [members]);

  // Calculate generational depth and statistics
  const stats: FamilyStats = useMemo(() => {
    let males = 0;
    let females = 0;
    let living = 0;
    let deceased = 0;
    let maxGen = 1;
    const branchCountMap: Record<string, number> = {};

    members.forEach(m => {
      if (m.gender === 'male') males++;
      else females++;

      if (m.is_living) living++;
      else deceased++;

      const gen = m.generation || 1;
      if (gen > maxGen) maxGen = gen;

      const br = m.branch || 'أخرى';
      branchCountMap[br] = (branchCountMap[br] || 0) + 1;
    });

    const branches = Object.entries(branchCountMap)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count);

    const patriarch = members.find(m => m.father_id === null && m.gender === 'male') || members[0];

    return {
      total: members.length,
      males,
      females,
      living,
      deceased,
      generationsCount: maxGen,
      branches,
      patriarchName: patriarch ? patriarch.full_name : 'حسن بن محمد آل بوعينين'
    };
  }, [members]);

  // Add Member
  const addMember = useCallback(async (data: Omit<FamilyMember, 'id'>, customId?: string) => {
    let calculatedGen = 1;
    if (data.father_id) {
      const father = memberMap.get(data.father_id);
      if (father) {
        calculatedGen = (father.generation || 1) + 1;
      }
    }

    const cleanDeathDate = data.is_living
      ? undefined
      : (typeof data.death_date === 'string' && data.death_date.trim() ? data.death_date.trim() : undefined);

    const newMember: FamilyMember = {
      ...data,
      id: customId?.trim() || `albuhasson-${Date.now()}`,
      generation: calculatedGen,
      death_date: cleanDeathDate,
      avatar_url: data.gender === 'male' ? data.avatar_url || '' : undefined
    };

    // Optimistic local state update
    setMembers(prev => [...prev, newMember]);

    // Push to Firestore cloud
    const path = `members/${newMember.id}`;
    try {
      const payload = sanitizeForFirestore(newMember);
      await setDoc(doc(db, 'members', newMember.id), payload);
    } catch (err) {
      console.error('Failed to persist new member to Firestore:', err);
      handleFirestoreError(err, OperationType.CREATE, path);
    }

    return newMember;
  }, [memberMap]);

  // Update Member
  const updateMember = useCallback(async (id: string, updates: Partial<FamilyMember>) => {
    const existing = memberMap.get(id);
    if (!existing) return;

    let generation = existing.generation;
    if (updates.father_id !== undefined && updates.father_id !== existing.father_id) {
      if (updates.father_id) {
        const father = memberMap.get(updates.father_id);
        generation = father ? (father.generation || 1) + 1 : 1;
      } else {
        generation = 1;
      }
    }

    const updatedMember: FamilyMember = {
      ...existing,
      ...updates,
      generation: updates.generation ?? generation
    };

    // Guarantee death_date is cleared in local state when living or blank
    const cleanDeathDate = updatedMember.is_living
      ? undefined
      : (typeof updatedMember.death_date === 'string' && updatedMember.death_date.trim()
          ? updatedMember.death_date.trim()
          : undefined);

    if (cleanDeathDate) {
      updatedMember.death_date = cleanDeathDate;
    } else {
      delete updatedMember.death_date;
    }

    if (updatedMember.gender === 'female') {
      delete updatedMember.avatar_url;
    }

    // Immediate optimistic local state update
    setMembers(prev => prev.map(m => (m.id === id ? updatedMember : m)));

    const path = `members/${id}`;
    try {
      // Pass explicit death_date key so sanitizeForFirestore emits deleteField() when living or cleared
      const payload = sanitizeForFirestore(
        {
          ...updatedMember,
          death_date: cleanDeathDate ?? ''
        },
        { isUpdate: true }
      );
      if (updatedMember.gender === 'female') {
        payload.avatar_url = '';
      }
      await setDoc(doc(db, 'members', id), payload, { merge: true });
    } catch (err) {
      console.error('Failed to update member in Firestore:', err);
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }, [memberMap]);

  // Targeted Avatar URL update (touches ONLY avatar_url + updatedAt in Firestore)
  const updateMemberAvatar = useCallback(async (id: string, avatarUrl: string) => {
    const cleanUrl = avatarUrl.trim().slice(0, 1000);

    // Optimistic local state update without touching any other fields
    setMembers(prev =>
      prev.map(m => {
        if (m.id !== id) return m;
        if (m.gender !== 'male') return m;
        return {
          ...m,
          avatar_url: cleanUrl || undefined
        };
      })
    );

    const path = `members/${id}`;
    try {
      await setDoc(
        doc(db, 'members', id),
        {
          avatar_url: cleanUrl,
          updatedAt: new Date().toISOString()
        },
        { merge: true }
      );
    } catch (err) {
      console.error('Failed to update member avatar_url in Firestore:', err);
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  }, []);

  // Targeted batch update of manual sibling ordering (`sort_order` = 1..N) — touches ONLY sort_order + updatedAt
  const updateChildrenSortOrder = useCallback(async (orderedMemberIds: string[]): Promise<boolean> => {
    if (!orderedMemberIds.length) return true;

    const orderAssignments = new Map<string, number>();
    const idsToWrite: string[] = [];
    orderedMemberIds.forEach((id, idx) => {
      const nextOrder = idx + 1;
      orderAssignments.set(id, nextOrder);
      const existing = memberMap.get(id);
      if (!existing || existing.sort_order !== nextOrder) {
        idsToWrite.push(id);
      }
    });

    // Optimistic local state update
    setMembers(prev =>
      prev.map(m => {
        const nextOrder = orderAssignments.get(m.id);
        if (nextOrder === undefined) return m;
        return {
          ...m,
          sort_order: nextOrder
        };
      })
    );

    if (idsToWrite.length === 0) return true;

    const nowIso = new Date().toISOString();
    try {
      const batch = writeBatch(db);
      idsToWrite.forEach(id => {
        const nextOrder = orderAssignments.get(id);
        if (nextOrder === undefined) return;
        batch.set(
          doc(db, 'members', id),
          {
            sort_order: nextOrder,
            updatedAt: nowIso
          },
          { merge: true }
        );
      });
      await batch.commit();
      return true;
    } catch (err) {
      console.error('Failed to persist sibling sort_order batch to Firestore:', err);
      handleFirestoreError(err, OperationType.WRITE, 'members');
      return false;
    }
  }, [memberMap]);

  // Delete Member
  const deleteMember = useCallback(async (id: string) => {
    // Optimistic local state
    setMembers(prev => {
      const memberToDelete = prev.find(m => m.id === id);
      const fallbackFatherId = memberToDelete?.father_id || null;

      return prev
        .filter(m => m.id !== id)
        .map(m => {
          if (m.father_id === id) {
            return { ...m, father_id: fallbackFatherId };
          }
          return m;
        });
    });

    // Delete in Firestore cloud
    const path = `members/${id}`;
    try {
      await deleteDoc(doc(db, 'members', id));
    } catch (err) {
      console.error('Failed to delete member from Firestore:', err);
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  }, []);

  // Import JSON with validation and cloud sync
  const importJSON = useCallback(async (jsonData: string) => {
    try {
      const parsed = JSON.parse(jsonData);
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('الملف لا يحتوي على بيانات أفراد صالحة.');
      }

      const sanitized: FamilyMember[] = parsed.map((item, idx) => ({
        id: item.id || `albuhasson-${Date.now()}-${idx}`,
        full_name: String(item.full_name || 'بدون اسم'),
        nickname: String(item.nickname || ''),
        gender: item.gender === 'female' ? 'female' : 'male',
        father_id: item.father_id ? String(item.father_id) : null,
        birth_date: String(item.birth_date || ''),
        death_date: !Boolean(item.is_living) && item.death_date ? String(item.death_date).trim() : undefined,
        is_living: Boolean(item.is_living),
        branch: item.branch ? String(item.branch) : 'الفرع العام',
        generation: Number(item.generation) || 1,
        sort_order:
          typeof item.sort_order === 'number' && Number.isFinite(item.sort_order)
            ? item.sort_order
            : undefined,
        spouse_info: item.spouse_info ? String(item.spouse_info) : '',
        marriages: Array.isArray(item.marriages) && item.marriages.length > 0
          ? sanitizeMarriageRecords(item.marriages)
          : undefined,
        mother_name: typeof item.mother_name === 'string' && item.mother_name.trim()
          ? item.mother_name.trim()
          : undefined,
        mother_id: typeof item.mother_id === 'string' && item.mother_id.trim()
          ? item.mother_id.trim()
          : undefined,
        bio: item.gender === 'male' ? (item.bio ? String(item.bio) : '') : undefined,
        avatar_url: item.gender === 'male' ? (item.avatar_url ? String(item.avatar_url) : '') : undefined,
        children_summary: item.gender === 'female' ? (item.children_summary ? String(item.children_summary) : '') : undefined,
        notes: item.gender === 'female' ? (item.notes ? String(item.notes) : '') : undefined
      }));

      // Update local state
      setMembers(sanitized);

      // Write to cloud in batches
      const batch = writeBatch(db);
      sanitized.forEach(m => {
        const docRef = doc(db, 'members', m.id);
        batch.set(docRef, sanitizeForFirestore(m), { merge: true });
      });
      await batch.commit();

      return { success: true, count: sanitized.length };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'خطأ غير معروف في قراءة ملف JSON';
      return { success: false, error: msg };
    }
  }, []);

  // Reset to initial heritage seed data from codebase
  const resetToDefault = useCallback(async () => {
    setMembers(INITIAL_FAMILY_DATA);
    localStorage.setItem(STORAGE_KEY, JSON.stringify(INITIAL_FAMILY_DATA));
    localStorage.setItem(VERSION_KEY, CURRENT_DATA_VERSION);
    await seedDatabaseToCloud();
  }, [seedDatabaseToCloud]);

  // Generate full TypeScript code to update src/data/initialFamilyData.ts permanently
  const exportTypeScriptCode = useCallback(() => {
    return `import { FamilyMember } from '../types/family';\n\nexport const INITIAL_FAMILY_DATA: FamilyMember[] = ${JSON.stringify(members, null, 2)};\n`;
  }, [members]);

  // Compute paternal lineage chain for a member up to the root ancestor
  const getPaternalLineage = useCallback((memberId: string): FamilyMember[] => {
    const chain: FamilyMember[] = [];
    const visited = new Set<string>();

    let current = memberMap.get(memberId);
    while (current && !visited.has(current.id)) {
      visited.add(current.id);
      chain.push(current);
      if (!current.father_id) break;
      current = memberMap.get(current.father_id);
    }

    return chain;
  }, [memberMap]);

  // Authoritative order index map for stable tie-breaking
  const orderIndexMap = useMemo(() => buildMemberOrderIndexMap(members), [members]);

  // Get direct children of a member sorted strictly: sort_order -> birth_date -> default order
  const getChildren = useCallback((memberId: string): FamilyMember[] => {
    const direct = members.filter(m => m.father_id === memberId);
    return sortSiblingsOldestFirst(direct, orderIndexMap);
  }, [members, orderIndexMap]);

  return {
    members,
    memberMap,
    stats,
    isCloudConnected,
    cloudSyncStatus,
    isSeeding,
    seedDatabaseToCloud,
    addMember,
    updateMember,
    updateMemberAvatar,
    updateChildrenSortOrder,
    deleteMember,
    importJSON,
    resetToDefault,
    exportTypeScriptCode,
    getPaternalLineage,
    getChildren
  };
}
