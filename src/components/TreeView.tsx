import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { hierarchy, tree, HierarchyPointNode } from 'd3-hierarchy';
import { linkVertical, linkHorizontal } from 'd3-shape';
import { FamilyMember } from '../types/family';
import { FemaleHeritageBadge } from './HeritageCrest';
import { MemberAvatarImg } from './MemberAvatarImg';
import { matchesArabic, getTreeCardDisplayName, getFirstNameOnly } from '../utils/arabicUtils';
import { matchesSubFamilyFilter } from '../utils/subFamilyUtils';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  Search,
  Maximize2,
  Minimize2,
  GitBranch,
  Compass,
  LayoutGrid,
  SlidersHorizontal,
  Sparkles,
  ChevronDown,
  Eye,
  Heart,
  Users2,
  Expand,
  Shrink,
  HelpCircle,
  CornerDownLeft,
  Navigation,
  Crown,
  Shield,
  Award,
  Gem,
  Flame,
  Waves,
  FileImage,
  Focus,
  ChevronLeft,
  Plus,
  X
} from 'lucide-react';

interface TreeViewProps {
  members: FamilyMember[];
  onSelectMember: (member: FamilyMember) => void;
  onOpenExportImage?: () => void;
  focusMemberRequest?: { member: FamilyMember; nonce: number } | null;
  subtreeRootMember?: FamilyMember | null;
  onClearSubtreeFocus?: () => void;
}

// Tree node structure for d3-hierarchy
interface TreeNodeData {
  id: string;
  member: FamilyMember;
  children?: TreeNodeData[];
}

export const TreeView: React.FC<TreeViewProps> = ({
  members,
  onSelectMember,
  onOpenExportImage,
  focusMemberRequest = null,
  subtreeRootMember = null,
  onClearSubtreeFocus
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);

  // Diagram Layout Mode:
  // 'horizontal' (Arab Kinship Diagram - Right to Left)
  // 'vertical' (Vertical Pedigree Diagram - Top to Bottom)
  // 'flow' (Compact Generational Mobile List)
  const [layoutMode, setLayoutMode] = useState<'horizontal' | 'vertical' | 'flow'>('vertical');

  // Canvas Pan & Zoom
  const [scale, setScale] = useState(0.85);
  const [position, setPosition] = useState({ x: 100, y: 230 });
  const [isDragging, setIsDragging] = useState(false);
  const [isTouchInteracting, setIsTouchInteracting] = useState(false);
  const [isCameraAnimating, setIsCameraAnimating] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });

  // Live refs mirroring transform state so rapid touch transitions never read stale closures
  const canvasLayerRef = useRef<HTMLDivElement>(null);
  const zoomReadoutRef = useRef<HTMLSpanElement>(null);
  const scaleRef = useRef(scale);
  const positionRef = useRef(position);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const cameraTimerRef = useRef<number | null>(null);

  useEffect(() => {
    positionRef.current = position;
    scaleRef.current = scale;
  }, [position, scale]);

  // Direct GPU-composited transform update (zero React re-renders during 60/120fps pan, pinch & inertia)
  const applyDirectTransform = useCallback((x: number, y: number, s: number) => {
    positionRef.current = { x, y };
    scaleRef.current = s;
    if (canvasLayerRef.current) {
      canvasLayerRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s})`;
    }
    if (zoomReadoutRef.current) {
      zoomReadoutRef.current.textContent = `${Math.round(s * 100)}%`;
    }
  }, []);

  const triggerSmoothCamera = useCallback(() => {
    setIsCameraAnimating(true);
    if (cameraTimerRef.current !== null) {
      window.clearTimeout(cameraTimerRef.current);
    }
    cameraTimerRef.current = window.setTimeout(() => {
      setIsCameraAnimating(false);
      cameraTimerRef.current = null;
    }, 560);
  }, []);

  useEffect(() => {
    return () => {
      if (cameraTimerRef.current !== null) {
        window.clearTimeout(cameraTimerRef.current);
      }
    };
  }, []);

  // Touch gesture tracking for fluid mobile pan, centered pinch zoom, inertia & double-tap
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchOriginClientRef = useRef<{ x: number; y: number } | null>(null);
  const touchMovedRef = useRef<boolean>(false);
  const suppressNextClickRef = useRef<boolean>(false);
  const mouseDownClientRef = useRef<{ x: number; y: number } | null>(null);
  const pinchStartDistRef = useRef<number | null>(null);
  const pinchStartScaleRef = useRef<number>(0.85);
  const pinchCanvasCenterRef = useRef<{ x: number; y: number } | null>(null);
  const lastTouchSampleRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const touchVelocityRef = useRef<{ vx: number; vy: number }>({ vx: 0, vy: 0 });
  const inertiaRafRef = useRef<number | null>(null);
  const lastTapRef = useRef<{ x: number; y: number; time: number } | null>(null);

  // Filters & Interactivity (All descendants collapsed by default for clean mobile browsing)
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedBranch, setSelectedBranch] = useState<string>('all');
  const [subFamilyFilter, setSubFamilyFilter] = useState<string>('all');
  const [genderFilter, setGenderFilter] = useState<'all' | 'male' | 'female'>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'living' | 'deceased'>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [showFiltersModal, setShowFiltersModal] = useState(false);
  const [showMiniMap, setShowMiniMap] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);

  // Refs for smart framing on initial load, branch expansion, and Header search focus
  const hasCenteredInitialRef = useRef(false);
  const pendingFocusExpandIdRef = useRef<string | null>(null);
  const pendingSearchFocusIdRef = useRef<string | null>(null);
  const prevLayoutModeRef = useRef<'horizontal' | 'vertical' | 'flow'>(layoutMode);
  const lastCenteredSearchRef = useRef<string>('');

  // Active Lineage Tracing (Hover / Selected)
  const [hoveredMemberId, setHoveredMemberId] = useState<string | null>(null);
  const [focusedMemberId, setFocusedMemberId] = useState<string | null>(null);

  // Quick lookup maps
  const { memberMap, childrenMap, rootMembers } = useMemo(() => {
    const map = new Map<string, FamilyMember>();
    const cMap = new Map<string, FamilyMember[]>();
    const roots: FamilyMember[] = [];

    members.forEach(m => {
      map.set(m.id, m);
      if (!m.father_id) {
        roots.push(m);
      } else {
        const arr = cMap.get(m.father_id) || [];
        arr.push(m);
        cMap.set(m.father_id, arr);
      }
    });

    roots.sort((a, b) => parseInt(a.birth_date || '0') - parseInt(b.birth_date || '0'));
    cMap.forEach(arr => arr.sort((a, b) => parseInt(a.birth_date || '0') - parseInt(b.birth_date || '0')));

    return { memberMap: map, childrenMap: cMap, rootMembers: roots };
  }, [members]);

  // Resolve concise family branch badge for each member (explicit branch/sub_family OR inferred via father_id ancestor)
  const branchBadgeMap = useMemo(() => {
    const GENERIC_BRANCHES = new Set([
      '',
      'الفرع العام',
      'العام',
      'الفرع الرئيسي والمؤسس',
      'الفرع الرئيسي',
      'عام'
    ]);

    const PALETTE = [
      'bg-sky-50/90 text-sky-800 border-sky-200/80',
      'bg-amber-50/90 text-amber-900 border-amber-200/80',
      'bg-emerald-50/90 text-emerald-800 border-emerald-200/80',
      'bg-indigo-50/90 text-indigo-800 border-indigo-200/80',
      'bg-teal-50/90 text-teal-800 border-teal-200/80',
      'bg-violet-50/90 text-violet-800 border-violet-200/80'
    ];

    const pickColor = (label: string) => {
      let hash = 0;
      for (let i = 0; i < label.length; i++) {
        hash = (hash * 31 + label.charCodeAt(i)) >>> 0;
      }
      return PALETTE[hash % PALETTE.length];
    };

    const result = new Map<string, { label: string; toneClass: string } | null>();

    members.forEach(m => {
      // Top-level family patriarch: avoid redundant branch pill
      if (!m.father_id) {
        result.set(m.id, null);
        return;
      }

      const ownBranch = (m.branch || '').trim();
      const ownSub = (m.sub_family || '').trim();

      let resolved = '';

      if (ownBranch && !GENERIC_BRANCHES.has(ownBranch)) {
        resolved = ownBranch;
      } else if (ownSub && !GENERIC_BRANCHES.has(ownSub) && ownSub !== 'آل جابر والنواصر') {
        resolved = ownSub;
      } else {
        // Walk up paternal lineage via father_id to find explicit branch or Generation-2 branch founder
        const visited = new Set<string>([m.id]);
        let curr: FamilyMember | undefined = memberMap.get(m.father_id);
        let topBranchChild: FamilyMember | null = null;

        while (curr && !visited.has(curr.id)) {
          visited.add(curr.id);
          const parent = curr.father_id ? memberMap.get(curr.father_id) : undefined;
          // Direct child of the overall patriarch is the natural branch founder
          if (parent && !parent.father_id) {
            topBranchChild = curr;
          }

          const b = (curr.branch || '').trim();
          const sf = (curr.sub_family || '').trim();
          if (b && !GENERIC_BRANCHES.has(b)) {
            resolved = b;
            break;
          }
          if (sf && !GENERIC_BRANCHES.has(sf) && sf !== 'آل جابر والنواصر') {
            resolved = sf;
            break;
          }
          curr = parent;
        }

        if (!resolved && topBranchChild) {
          const founderFirst = getFirstNameOnly(topBranchChild.full_name);
          if (founderFirst) {
            resolved = `فرع ${founderFirst}`;
          }
        }
      }

      if (resolved) {
        result.set(m.id, { label: resolved, toneClass: pickColor(resolved) });
      } else {
        result.set(m.id, null);
      }
    });

    return result;
  }, [members, memberMap]);

  // Direct & total descendants count per member (used for continuation badges)
  const descendantsCountMap = useMemo(() => {
    const counts = new Map<string, { direct: number; total: number }>();

    const computeTotal = (id: string, visited = new Set<string>()): number => {
      if (counts.has(id)) return counts.get(id)!.total;
      if (visited.has(id)) return 0;
      visited.add(id);

      const directChildren = childrenMap.get(id) || [];
      let total = directChildren.length;
      for (const child of directChildren) {
        total += computeTotal(child.id, visited);
      }
      counts.set(id, { direct: directChildren.length, total });
      return total;
    };

    members.forEach(m => {
      computeTotal(m.id);
    });

    return counts;
  }, [members, childrenMap]);

  // All member IDs inside the focused subtree (used for Flow view filtering & auto-expansion)
  const subtreeMemberIds = useMemo(() => {
    if (!subtreeRootMember) return null;
    const set = new Set<string>();
    const collect = (id: string) => {
      if (set.has(id)) return;
      set.add(id);
      const children = childrenMap.get(id) || [];
      children.forEach(c => collect(c.id));
    };
    collect(subtreeRootMember.id);
    return set;
  }, [subtreeRootMember, childrenMap]);

  // Branches list
  const branches = useMemo(() => {
    const set = new Set<string>();
    members.forEach(m => {
      if (m.branch) set.add(m.branch);
    });
    return Array.from(set);
  }, [members]);

  // Search match IDs
  const searchMatchIds = useMemo(() => {
    const set = new Set<string>();
    if (!searchQuery.trim()) return set;
    members.forEach(m => {
      if (
        matchesArabic(m.full_name, searchQuery) ||
        matchesArabic(m.nickname, searchQuery) ||
        matchesArabic(m.spouse_info, searchQuery)
      ) {
        set.add(m.id);
      }
    });
    return set;
  }, [members, searchQuery]);

  // Active lineage chain computation
  const activeId = hoveredMemberId || focusedMemberId;

  const { ancestorIds, descendantIds, activeLineageChain, focusedMember } = useMemo(() => {
    const ancestors = new Set<string>();
    const descendants = new Set<string>();
    const chain: FamilyMember[] = [];

    const member = activeId ? memberMap.get(activeId) || null : null;

    if (member) {
      chain.push(member);

      // Ancestor paternal climb
      let currentFatherId = member.father_id;
      const visited = new Set<string>();
      while (currentFatherId && !visited.has(currentFatherId)) {
        visited.add(currentFatherId);
        ancestors.add(currentFatherId);
        const father = memberMap.get(currentFatherId);
        if (father) {
          chain.unshift(father);
          currentFatherId = father.father_id;
        } else {
          break;
        }
      }

      // Descendants recursive search
      const addDescendants = (id: string) => {
        const children = childrenMap.get(id) || [];
        children.forEach(c => {
          descendants.add(c.id);
          addDescendants(c.id);
        });
      };
      addDescendants(member.id);
    }

    return {
      ancestorIds: ancestors,
      descendantIds: descendants,
      activeLineageChain: chain,
      focusedMember: member
    };
  }, [activeId, memberMap, childrenMap]);

  // Determine kinship label relative to focused member
  const getKinshipLabel = useCallback(
    (targetId: string): string | null => {
      if (!focusedMember) return null;
      if (targetId === focusedMember.id) return 'الفرد المحدد';
      if (focusedMember.father_id === targetId) return 'الأب المباشر';
      if (ancestorIds.has(targetId)) return 'جد / سلف صاعد';
      if (descendantIds.has(targetId)) {
        const directChildren = childrenMap.get(focusedMember.id) || [];
        if (directChildren.some(c => c.id === targetId)) {
          const ch = memberMap.get(targetId);
          return ch?.gender === 'female' ? 'ابنة' : 'ابن';
        }
        return 'حفيد / ذرية';
      }
      if (focusedMember.father_id) {
        const siblings = childrenMap.get(focusedMember.father_id) || [];
        if (siblings.some(s => s.id === targetId)) {
          const sib = memberMap.get(targetId);
          return sib?.gender === 'female' ? 'أخت شقيقة' : 'أخ شقيق';
        }
      }
      return null;
    },
    [focusedMember, ancestorIds, descendantIds, childrenMap, memberMap]
  );

  // Automatically open ancestor chains when searching or filtering so matches stay reachable
  const autoExpandedIds = useMemo(() => {
    const set = new Set<string>();
    const hasSearch = searchQuery.trim().length > 0;
    const hasFilter =
      selectedBranch !== 'all' ||
      subFamilyFilter !== 'all' ||
      genderFilter !== 'all' ||
      statusFilter !== 'all';

    if (!hasSearch && !hasFilter) return set;

    members.forEach(m => {
      const matchesSearch = !hasSearch || searchMatchIds.has(m.id);
      const matchesBranch = selectedBranch === 'all' || m.branch === selectedBranch;
      const matchesSubFamily = subFamilyFilter === 'all' || matchesSubFamilyFilter(m, subFamilyFilter, memberMap);
      const matchesGender = genderFilter === 'all' || m.gender === genderFilter;
      const matchesStatus =
        statusFilter === 'all' ||
        (statusFilter === 'living' && m.is_living) ||
        (statusFilter === 'deceased' && !m.is_living);

      if (matchesSearch && matchesBranch && matchesSubFamily && matchesGender && matchesStatus) {
        let currentFatherId = m.father_id;
        const visited = new Set<string>();
        while (currentFatherId && !visited.has(currentFatherId)) {
          visited.add(currentFatherId);
          set.add(currentFatherId);
          const father = memberMap.get(currentFatherId);
          currentFatherId = father?.father_id || null;
        }
      }
    });

    return set;
  }, [members, searchQuery, searchMatchIds, selectedBranch, subFamilyFilter, genderFilter, statusFilter, memberMap]);

  const effectiveExpandedIds = useMemo(() => {
    if (autoExpandedIds.size === 0) return expandedIds;
    const merged = new Set(expandedIds);
    autoExpandedIds.forEach(id => merged.add(id));
    return merged;
  }, [expandedIds, autoExpandedIds]);

  // Toggle node expand/collapse
  const handleToggleCollapse = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    const isCurrentlyOpen = effectiveExpandedIds.has(id);

    setExpandedIds(prev => {
      const next = new Set(prev);
      if (isCurrentlyOpen) {
        next.delete(id);
      } else {
        next.add(id);
        pendingFocusExpandIdRef.current = id;
      }
      return next;
    });
  };

  // Expand all / Collapse to Generation 2
  const handleExpandAll = () => {
    const idsWithChildren = new Set<string>();
    childrenMap.forEach((_, parentId) => idsWithChildren.add(parentId));
    triggerSmoothCamera();
    setExpandedIds(idsWithChildren);
    pendingFocusExpandIdRef.current = '__FIT_ALL__';
  };

  // Collapse all deeper branches back to Generation 2 (keeps Gen 1 roots expanded so Gen 1 & Gen 2 remain cleanly visible)
  const handleCollapseToGen2 = () => {
    const gen1Ids = new Set<string>();
    members.forEach(m => {
      if (!m.father_id || (m.generation || 1) < 2) {
        if ((childrenMap.get(m.id)?.length || 0) > 0) {
          gen1Ids.add(m.id);
        }
      }
    });
    triggerSmoothCamera();
    setExpandedIds(gen1Ids);
    setFocusedMemberId(null);
    pendingFocusExpandIdRef.current = gen1Ids.size > 0 ? '__FIT_ALL__' : '__RESET_ROOT__';
  };

  // Smooth orientation toggle between Horizontal (RTL) and Vertical (Top-to-Bottom)
  const handleToggleOrientation = () => {
    triggerSmoothCamera();
    setLayoutMode(prev => (prev === 'horizontal' ? 'vertical' : 'horizontal'));
  };

  // Track last handled header search nonce so orientation/filter changes never replay an old focus request
  const lastHandledFocusNonceRef = useRef<number>(0);

  // Header Quick Search Focus: Auto-Expand Ancestors + Highlight Lineage Path + Smooth Pan & Center
  useEffect(() => {
    if (!focusMemberRequest?.member) return;
    if (focusMemberRequest.nonce === lastHandledFocusNonceRef.current) return;
    lastHandledFocusNonceRef.current = focusMemberRequest.nonce;

    const target = focusMemberRequest.member;

    // Ensure graphical canvas is visible so lineage highlight & smooth pan are shown
    setLayoutMode(prev => (prev === 'flow' ? 'horizontal' : prev));

    // Clear restrictive filters so the selected person & entire paternal chain are guaranteed visible
    setSelectedBranch('all');
    setSubFamilyFilter('all');
    setGenderFilter('all');
    setStatusFilter('all');
    setSearchQuery('');

    // Walk up paternal chain and auto-expand all ancestors
    const ancestorsToExpand: string[] = [];
    let currentFatherId = target.father_id;
    const visited = new Set<string>();
    while (currentFatherId && !visited.has(currentFatherId)) {
      visited.add(currentFatherId);
      ancestorsToExpand.push(currentFatherId);
      const father = memberMap.get(currentFatherId);
      currentFatherId = father?.father_id || null;
    }

    setExpandedIds(prev => {
      const next = new Set(prev);
      ancestorsToExpand.forEach(id => next.add(id));
      return next;
    });

    setHoveredMemberId(null);
    setFocusedMemberId(target.id);
    pendingSearchFocusIdRef.current = target.id;
    triggerSmoothCamera();
  }, [focusMemberRequest, memberMap, triggerSmoothCamera]);

  // Subtree Focus Mode transitions: expand focused branch & smoothly fit view on enter/exit
  const prevSubtreeRootIdRef = useRef<string | null>(null);
  useEffect(() => {
    const nextRootId = subtreeRootMember?.id || null;
    if (nextRootId === prevSubtreeRootIdRef.current) return;
    prevSubtreeRootIdRef.current = nextRootId;

    if (nextRootId) {
      // Ensure graphical tree canvas is shown when entering Subtree Focus Mode
      setLayoutMode(prev => (prev === 'flow' ? 'vertical' : prev));

      // Clear restrictive filters so the entire branch displays clearly
      setSelectedBranch('all');
      setSubFamilyFilter('all');
      setGenderFilter('all');
      setStatusFilter('all');
      setSearchQuery('');

      // Expand the focused root and all its descendants with children for effortless viewing
      const idsToExpand = new Set<string>();
      const collectExpandable = (id: string, visited = new Set<string>()) => {
        if (visited.has(id)) return;
        visited.add(id);
        const kids = childrenMap.get(id) || [];
        if (kids.length > 0) {
          idsToExpand.add(id);
          kids.forEach(k => collectExpandable(k.id, visited));
        }
      };
      collectExpandable(nextRootId);

      setExpandedIds(idsToExpand);
      setHoveredMemberId(null);
      setFocusedMemberId(null);
      pendingFocusExpandIdRef.current = '__FIT_ALL__';
      triggerSmoothCamera();
    } else {
      // Exiting Subtree Focus Mode -> return cleanly to full tree overview
      const gen1Ids = new Set<string>();
      members.forEach(m => {
        if (!m.father_id || (m.generation || 1) < 2) {
          if ((childrenMap.get(m.id)?.length || 0) > 0) {
            gen1Ids.add(m.id);
          }
        }
      });
      setExpandedIds(gen1Ids);
      setHoveredMemberId(null);
      setFocusedMemberId(null);
      pendingFocusExpandIdRef.current = gen1Ids.size > 0 ? '__FIT_ALL__' : '__RESET_ROOT__';
      triggerSmoothCamera();
    }
  }, [subtreeRootMember, childrenMap, members, triggerSmoothCamera]);

  // Build D3 Hierarchical tree model
  const d3TreeData = useMemo(() => {
    if (!subtreeRootMember && rootMembers.length === 0) return null;

    // Filter helper
    const isMemberVisible = (m: FamilyMember): boolean => {
      if (selectedBranch !== 'all' && m.branch && m.branch !== selectedBranch) {
        // keep if any descendant matches the branch
        const hasMatchingChild = (cid: string): boolean => {
          const children = childrenMap.get(cid) || [];
          return children.some(c => c.branch === selectedBranch || hasMatchingChild(c.id));
        };
        if (!hasMatchingChild(m.id)) return false;
      }
      if (subFamilyFilter !== 'all') {
        const matches = matchesSubFamilyFilter(m, subFamilyFilter, memberMap);
        const hasMatchingSubFamilyChild = (cid: string): boolean => {
          const children = childrenMap.get(cid) || [];
          return children.some(c => matchesSubFamilyFilter(c, subFamilyFilter, memberMap) || hasMatchingSubFamilyChild(c.id));
        };
        if (!matches && !hasMatchingSubFamilyChild(m.id)) return false;
      }
      if (genderFilter !== 'all' && m.gender !== genderFilter) {
        // keep if has matching descendants
        const hasMatchingGender = (cid: string): boolean => {
          const children = childrenMap.get(cid) || [];
          return children.some(c => c.gender === genderFilter || hasMatchingGender(c.id));
        };
        if (!hasMatchingGender(m.id)) return false;
      }
      if (statusFilter === 'living' && !m.is_living) return false;
      if (statusFilter === 'deceased' && m.is_living) return false;
      return true;
    };

    const buildSubtree = (m: FamilyMember): TreeNodeData => {
      const isExpanded = effectiveExpandedIds.has(m.id);
      if (!isExpanded) {
        return { id: m.id, member: m };
      }

      const rawChildren = childrenMap.get(m.id) || [];
      const visibleChildren = rawChildren.filter(isMemberVisible);

      return {
        id: m.id,
        member: m,
        children: visibleChildren.length > 0 ? visibleChildren.map(buildSubtree) : undefined
      };
    };

    // Subtree Focus Mode: root directly at the chosen branch ancestor
    if (subtreeRootMember) {
      return buildSubtree(subtreeRootMember);
    }

    // If single root patriarch
    if (rootMembers.length === 1) {
      return buildSubtree(rootMembers[0]);
    }

    // Virtual dynasty root if multiple roots exist
    const virtualPatriarch: FamilyMember = {
      id: 'patriarch-virtual-root',
      full_name: 'سلالة آل بوعينين (فخذ النواصر)',
      nickname: 'النسب الجامع والمؤسس',
      gender: 'male',
      father_id: null,
      birth_date: 'القرن 13 هـ',
      is_living: false,
      branch: 'الفرع الجامع',
      generation: 0,
      bio: 'شجرة أنساب وقرابة عائلة البوحسون المتصلة'
    };

    return {
      id: virtualPatriarch.id,
      member: virtualPatriarch,
      children: rootMembers.filter(isMemberVisible).map(buildSubtree)
    };
  }, [subtreeRootMember, rootMembers, childrenMap, memberMap, selectedBranch, subFamilyFilter, genderFilter, statusFilter, effectiveExpandedIds]);

  // Compute D3 Tree Layout with D3-Hierarchy
  // Refined compact proportions tailored around First Name + Subtle Branch Pill + Descendants Counter
  const CARD_WIDTH = 172;
  const CARD_HEIGHT = 116;
  const LEVEL_GAP_Y = 76; // Generous vertical tier spacing for +N continuation handles & crisp vertical flow
  const LEVEL_HEIGHT = CARD_HEIGHT + LEVEL_GAP_Y; // 192px total height per generational tier
  const LEVEL_WIDTH = CARD_WIDTH + 76; // 248px total width per generational tier in horizontal

  const { nodes, links, bounds, distinctGenerations } = useMemo(() => {
    if (!d3TreeData) {
      return {
        nodes: [],
        links: [],
        bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 },
        distinctGenerations: []
      };
    }

    const rootHierarchy = hierarchy<TreeNodeData>(d3TreeData, d => d.children);

    let layout;
    let computedNodes: HierarchyPointNode<TreeNodeData>[] = [];
    let treeRoot: HierarchyPointNode<TreeNodeData>;

    if (layoutMode === 'horizontal') {
      // Horizontal Arab Kinship Layout (founders on right, branches flowing left)
      layout = tree<TreeNodeData>()
        .nodeSize([CARD_HEIGHT + 36, LEVEL_WIDTH])
        .separation((a, b) => (a.parent === b.parent ? 1.12 : 1.32));

      treeRoot = layout(rootHierarchy);
      computedNodes = treeRoot.descendants();
    } else {
      // Vertical Pedigree Layout (founders at top, branches descending — default)
      layout = tree<TreeNodeData>()
        .nodeSize([CARD_WIDTH + 34, LEVEL_HEIGHT])
        .separation((a, b) => (a.parent === b.parent ? 1.1 : 1.3));

      treeRoot = layout(rootHierarchy);
      computedNodes = treeRoot.descendants();
    }

    // STRICT GENERATIONAL PLACEMENT:
    // Ensure every single generation occupies its own level/tier without drift or cross-level pollution
    const hasVirtualRoot = !subtreeRootMember && rootMembers.length > 1;
    computedNodes.forEach(node => {
      const isVirtual = node.data.id === 'patriarch-virtual-root';
      const explicitGen = node.data.member.generation;
      const gen = isVirtual
        ? 0
        : (explicitGen && explicitGen >= 1 ? explicitGen : node.depth + (hasVirtualRoot ? 0 : 1));

      if (layoutMode === 'horizontal') {
        node.y = isVirtual ? -LEVEL_WIDTH : (gen - 1) * LEVEL_WIDTH;
      } else {
        node.y = isVirtual ? -LEVEL_HEIGHT : (gen - 1) * LEVEL_HEIGHT;
      }
    });

    // Compute bounding box
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    computedNodes.forEach(node => {
      let x = 0;
      let y = 0;
      if (layoutMode === 'horizontal') {
        // In horizontal layout, founder on right (RTL Arab orientation): invert y axis
        x = -node.y;
        y = node.x;
      } else {
        x = node.x;
        y = node.y;
      }

      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    });

    if (minX === Infinity) {
      minX = 0; maxX = 0; minY = 0; maxY = 0;
    }

    const width = Math.max(maxX - minX + CARD_WIDTH * 2, 800);
    const height = Math.max(maxY - minY + CARD_HEIGHT * 2, 600);

    // Collect distinct generation numbers for background guide ribbons
    const genSet = new Set<number>();
    computedNodes.forEach(n => {
      const isVirtual = n.data.id === 'patriarch-virtual-root';
      if (!isVirtual) {
        const explicitGen = n.data.member.generation;
        const g = explicitGen && explicitGen >= 1 ? explicitGen : n.depth + (hasVirtualRoot ? 0 : 1);
        genSet.add(g);
      }
    });
    const sortedGens = Array.from(genSet).sort((a, b) => a - b);

    // Links computed with clean card-edge connections (never slicing through card bodies)
    const computedLinks = treeRoot.links().map(l => {
      let sourceX = 0;
      let sourceY = 0;
      let targetX = 0;
      let targetY = 0;

      if (layoutMode === 'horizontal') {
        // Exit from parent LEFT edge, enter child RIGHT edge
        const sourceCenterPosX = -l.source.y;
        const sourceCenterPosY = l.source.x;
        const targetCenterPosX = -l.target.y;
        const targetCenterPosY = l.target.x;

        sourceX = sourceCenterPosX - CARD_WIDTH / 2;
        sourceY = sourceCenterPosY;
        targetX = targetCenterPosX + CARD_WIDTH / 2;
        targetY = targetCenterPosY;
      } else {
        // Exit from parent BOTTOM edge, enter child TOP edge
        sourceX = l.source.x;
        sourceY = l.source.y + CARD_HEIGHT / 2;
        targetX = l.target.x;
        targetY = l.target.y - CARD_HEIGHT / 2;
      }

      return {
        source: l.source.data.member,
        target: l.target.data.member,
        sourceX,
        sourceY,
        targetX,
        targetY
      };
    });

    return {
      nodes: computedNodes,
      links: computedLinks,
      bounds: { minX, maxX, minY, maxY, width, height },
      distinctGenerations: sortedGens
    };
  }, [d3TreeData, layoutMode, rootMembers.length, subtreeRootMember]);

  // Generate SVG path for links using smooth, non-intersecting cubic bezier curves
  const generateLinkPath = useCallback(
    (link: { sourceX: number; sourceY: number; targetX: number; targetY: number }) => {
      if (layoutMode === 'horizontal') {
        // Horizontal curve from parent left edge to child right edge
        const { sourceX, sourceY, targetX, targetY } = link;
        const midX = (sourceX + targetX) / 2;
        return `M ${sourceX} ${sourceY} C ${midX} ${sourceY}, ${midX} ${targetY}, ${targetX} ${targetY}`;
      } else {
        // Vertical curve from parent bottom edge to child top edge
        const { sourceX, sourceY, targetX, targetY } = link;
        const midY = (sourceY + targetY) / 2;
        return `M ${sourceX} ${sourceY} C ${sourceX} ${midY}, ${targetX} ${midY}, ${targetX} ${targetY}`;
      }
    },
    [layoutMode]
  );

  // Cancel any active swipe momentum animation
  const stopInertia = useCallback(() => {
    if (inertiaRafRef.current !== null) {
      cancelAnimationFrame(inertiaRafRef.current);
      inertiaRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopInertia();
  }, [stopInertia]);

  // Pan handlers (Mouse — GPU-direct dragging with zero re-renders per frame)
  const handleMouseDown = (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button, input, select, a')) return;
    stopInertia();
    mouseDownClientRef.current = { x: e.clientX, y: e.clientY };
    suppressNextClickRef.current = false;
    setIsDragging(true);
    dragStartRef.current = {
      x: e.clientX - positionRef.current.x,
      y: e.clientY - positionRef.current.y
    };
    setDragStart(dragStartRef.current);
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!isDragging) return;
    if (mouseDownClientRef.current) {
      const dist = Math.hypot(
        e.clientX - mouseDownClientRef.current.x,
        e.clientY - mouseDownClientRef.current.y
      );
      if (dist > 6) {
        suppressNextClickRef.current = true;
      }
    }
    applyDirectTransform(
      e.clientX - dragStartRef.current.x,
      e.clientY - dragStartRef.current.y,
      scaleRef.current
    );
  };

  const handleMouseUp = () => {
    if (!isDragging) return;
    setIsDragging(false);
    mouseDownClientRef.current = null;
    setPosition({ ...positionRef.current });
    if (suppressNextClickRef.current) {
      setTimeout(() => {
        suppressNextClickRef.current = false;
      }, 60);
    }
  };

  // Anchor-Point Zoom Helper (Stable reference via live refs so native wheel/touch listeners never detach mid-gesture)
  const zoomAtPoint = useCallback((targetScale: number, screenPoint?: { x: number; y: number }) => {
    stopInertia();
    const clampedScale = Math.min(Math.max(0.2, targetScale), 2.2);
    const container = containerRef.current;
    if (!container) {
      scaleRef.current = clampedScale;
      setScale(clampedScale);
      return;
    }
    const rect = container.getBoundingClientRect();
    const sx = screenPoint ? screenPoint.x - rect.left : rect.width / 2;
    const sy = screenPoint ? screenPoint.y - rect.top : rect.height / 2;

    const currentPos = positionRef.current;
    const currentScale = scaleRef.current;

    const cx = (sx - currentPos.x) / currentScale;
    const cy = (sy - currentPos.y) / currentScale;

    const newX = sx - cx * clampedScale;
    const newY = sy - cy * clampedScale;

    applyDirectTransform(newX, newY, clampedScale);
    setScale(clampedScale);
    setPosition({ x: newX, y: newY });
  }, [applyDirectTransform, stopInertia]);

  // Non-passive Wheel, TouchMove & Safari Gesture listeners (prevents page scroll/rubber-band & native pinch hijacking)
  useEffect(() => {
    const el = containerRef.current;
    if (!el || layoutMode === 'flow') return;

    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY < 0 ? 1.1 : 0.9;
      zoomAtPoint(scaleRef.current * zoomFactor, { x: e.clientX, y: e.clientY });
    };

    const onTouchMovePrevent = (e: TouchEvent) => {
      if (e.touches.length >= 2 || touchMovedRef.current) {
        e.preventDefault();
      }
    };

    const onGesturePrevent = (e: Event) => {
      e.preventDefault();
    };

    el.addEventListener('wheel', onWheelNative, { passive: false });
    el.addEventListener('touchmove', onTouchMovePrevent, { passive: false });
    el.addEventListener('gesturestart', onGesturePrevent, { passive: false });
    el.addEventListener('gesturechange', onGesturePrevent, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheelNative);
      el.removeEventListener('touchmove', onTouchMovePrevent);
      el.removeEventListener('gesturestart', onGesturePrevent);
      el.removeEventListener('gesturechange', onGesturePrevent);
    };
  }, [layoutMode, zoomAtPoint]);

  // Touch Handlers for Fluid 60/120fps Mobile Navigation (Zero React re-renders during drag/pinch/inertia):
  // - 1-Finger Pan anywhere on canvas (including over cards, with tap-vs-drag detection)
  // - 2-Finger Centered Pinch-to-Zoom + simultaneous pan
  // - Swipe Inertia / Momentum decay on release
  // - Double-tap on canvas to zoom in/out
  const handleTouchStart = (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest('button, input, select, a')) return;

    stopInertia();
    const container = containerRef.current;
    const rect = container
      ? container.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

    if (e.touches.length === 1) {
      const t = e.touches[0];
      touchStartRef.current = {
        x: t.clientX - positionRef.current.x,
        y: t.clientY - positionRef.current.y
      };
      touchOriginClientRef.current = { x: t.clientX, y: t.clientY };
      touchMovedRef.current = false;
      suppressNextClickRef.current = false;
      pinchStartDistRef.current = null;
      pinchCanvasCenterRef.current = null;
      lastTouchSampleRef.current = { x: t.clientX, y: t.clientY, time: performance.now() };
      touchVelocityRef.current = { vx: 0, vy: 0 };
      setIsTouchInteracting(true);
    } else if (e.touches.length >= 2) {
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
      pinchStartDistRef.current = dist > 0 ? dist : 1;
      pinchStartScaleRef.current = scaleRef.current;
      touchMovedRef.current = true;
      suppressNextClickRef.current = true;
      touchVelocityRef.current = { vx: 0, vy: 0 };

      const midX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const midY = (t0.clientY + t1.clientY) / 2 - rect.top;

      pinchCanvasCenterRef.current = {
        x: (midX - positionRef.current.x) / scaleRef.current,
        y: (midY - positionRef.current.y) / scaleRef.current
      };
      setIsTouchInteracting(true);
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    const container = containerRef.current;
    const rect = container
      ? container.getBoundingClientRect()
      : { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };

    if (e.touches.length === 1 && touchStartRef.current) {
      const t = e.touches[0];
      if (touchOriginClientRef.current) {
        const movedDist = Math.hypot(
          t.clientX - touchOriginClientRef.current.x,
          t.clientY - touchOriginClientRef.current.y
        );
        if (movedDist > 8) {
          touchMovedRef.current = true;
          suppressNextClickRef.current = true;
        }
      }

      if (touchMovedRef.current) {
        const now = performance.now();
        if (lastTouchSampleRef.current) {
          const dt = Math.max(now - lastTouchSampleRef.current.time, 8);
          if (dt < 80) {
            const instVx = (t.clientX - lastTouchSampleRef.current.x) / dt;
            const instVy = (t.clientY - lastTouchSampleRef.current.y) / dt;
            touchVelocityRef.current = {
              vx: touchVelocityRef.current.vx * 0.4 + instVx * 0.6,
              vy: touchVelocityRef.current.vy * 0.4 + instVy * 0.6
            };
          }
        }
        lastTouchSampleRef.current = { x: t.clientX, y: t.clientY, time: now };

        applyDirectTransform(
          t.clientX - touchStartRef.current.x,
          t.clientY - touchStartRef.current.y,
          scaleRef.current
        );
      }
    } else if (e.touches.length >= 2 && pinchStartDistRef.current && pinchCanvasCenterRef.current) {
      // 2-Finger Pinch Zoom centered under fingers + smooth simultaneous pan
      const t0 = e.touches[0];
      const t1 = e.touches[1];
      const dist = Math.hypot(t0.clientX - t1.clientX, t0.clientY - t1.clientY);
      const ratio = dist / pinchStartDistRef.current;
      const targetScale = Math.min(Math.max(0.2, pinchStartScaleRef.current * ratio), 2.2);

      const currMidX = (t0.clientX + t1.clientX) / 2 - rect.left;
      const currMidY = (t0.clientY + t1.clientY) / 2 - rect.top;

      const cx = pinchCanvasCenterRef.current.x;
      const cy = pinchCanvasCenterRef.current.y;

      touchMovedRef.current = true;
      suppressNextClickRef.current = true;

      applyDirectTransform(
        currMidX - cx * targetScale,
        currMidY - cy * targetScale,
        targetScale
      );
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      // Transition cleanly from 2-finger pinch back to 1-finger pan using live positionRef without jumping
      const t = e.touches[0];
      touchStartRef.current = {
        x: t.clientX - positionRef.current.x,
        y: t.clientY - positionRef.current.y
      };
      touchOriginClientRef.current = { x: t.clientX, y: t.clientY };
      lastTouchSampleRef.current = { x: t.clientX, y: t.clientY, time: performance.now() };
      pinchStartDistRef.current = null;
      pinchCanvasCenterRef.current = null;
    } else if (e.touches.length === 0) {
      const wasMoved = touchMovedRef.current;
      const wasPinching = pinchStartDistRef.current !== null;
      const targetEl = e.target as HTMLElement;
      const tappedOnCard = Boolean(targetEl.closest('.node-card'));

      // Double-tap on empty canvas smoothly toggles zoom at tap point
      if (!wasMoved && !tappedOnCard && e.changedTouches.length === 1) {
        const ct = e.changedTouches[0];
        const now = performance.now();
        const prevTap = lastTapRef.current;
        if (
          prevTap &&
          now - prevTap.time < 300 &&
          Math.hypot(ct.clientX - prevTap.x, ct.clientY - prevTap.y) < 32
        ) {
          lastTapRef.current = null;
          setIsTouchInteracting(false);
          const currentScale = scaleRef.current;
          const nextScale = currentScale < 1.15 ? Math.min(currentScale * 1.45, 1.55) : 0.78;
          zoomAtPoint(nextScale, { x: ct.clientX, y: ct.clientY });
          return;
        } else {
          lastTapRef.current = { x: ct.clientX, y: ct.clientY, time: now };
        }
      }

      // Gentle GPU-direct inertial glide after quick swipe
      let startedInertia = false;
      if (wasMoved && !wasPinching) {
        let { vx, vy } = touchVelocityRef.current;
        const speed = Math.hypot(vx, vy);
        if (speed > 0.15) {
          startedInertia = true;
          let lastTime = performance.now();
          const step = (now: number) => {
            const dt = Math.min(now - lastTime, 32);
            lastTime = now;
            const friction = Math.pow(0.92, dt / 16);
            vx *= friction;
            vy *= friction;
            if (Math.hypot(vx, vy) < 0.03) {
              inertiaRafRef.current = null;
              setIsTouchInteracting(false);
              setPosition({ ...positionRef.current });
              return;
            }
            applyDirectTransform(
              positionRef.current.x + vx * dt,
              positionRef.current.y + vy * dt,
              scaleRef.current
            );
            inertiaRafRef.current = requestAnimationFrame(step);
          };
          inertiaRafRef.current = requestAnimationFrame(step);
        }
      }

      touchStartRef.current = null;
      touchOriginClientRef.current = null;
      lastTouchSampleRef.current = null;
      pinchStartDistRef.current = null;
      pinchCanvasCenterRef.current = null;

      if (!startedInertia) {
        setIsTouchInteracting(false);
        if (wasMoved) {
          setScale(scaleRef.current);
          setPosition({ ...positionRef.current });
        }
      }

      if (suppressNextClickRef.current) {
        setTimeout(() => {
          suppressNextClickRef.current = false;
        }, 80);
      }
    }
  };

  // Compute safe vertical clearance below floating top toolbar & above bottom controls/dock
  const getSafeVerticalInsets = useCallback((isMobile: boolean) => {
    const measuredToolbarH = toolbarRef.current?.getBoundingClientRect().height || 0;
    const baseToolbarH = measuredToolbarH > 0 ? measuredToolbarH : isMobile ? 128 : 76;
    // Top offset = toolbar top (12px) + toolbar height + generous breathing room (32px)
    const topSafe = Math.ceil(baseToolbarH) + 44;
    // Bottom offset clears mobile iOS bottom nav dock / desktop floating zoom bar
    const bottomSafe = isMobile ? 116 : 84;
    return { topSafe, bottomSafe };
  }, []);

  // Fit Entire Family Tree into Viewport (Strictly below floating toolbar)
  const handleFitView = useCallback(() => {
    const container = containerRef.current;
    const containerW = container?.clientWidth || window.innerWidth;
    const containerH = container?.clientHeight || window.innerHeight;
    const isMobile = containerW < 768;
    const { topSafe, bottomSafe } = getSafeVerticalInsets(isMobile);

    const treeW = bounds.maxX - bounds.minX + CARD_WIDTH + 80;
    const treeH = bounds.maxY - bounds.minY + CARD_HEIGHT + 48;

    if (treeW <= 0 || treeH <= 0) return;

    const usableW = Math.max(containerW - 36, 220);
    const usableH = Math.max(containerH - topSafe - bottomSafe, 220);

    const scaleX = usableW / treeW;
    const scaleY = usableH / treeH;
    const optimalScale = Math.min(Math.max(Math.min(scaleX, scaleY), 0.25), 1.15);

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;
    const safeMidY = topSafe + usableH / 2;

    let targetY = safeMidY - centerY * optimalScale;
    // Guarantee the topmost card's top edge never goes under the floating toolbar
    const minCardTopY = (bounds.minY - CARD_HEIGHT / 2) * optimalScale + targetY;
    if (minCardTopY < topSafe) {
      targetY += topSafe - minCardTopY;
    }

    setScale(optimalScale);
    setPosition({
      x: containerW / 2 - centerX * optimalScale,
      y: targetY
    });
    setFocusedMemberId(null);
  }, [bounds, getSafeVerticalInsets]);

  // Reset & Center View (Places top patriarch card completely clear below floating toolbar)
  const handleResetView = useCallback(() => {
    const container = containerRef.current;
    const containerW = container?.clientWidth || window.innerWidth;
    const containerH = container?.clientHeight || window.innerHeight;
    const isMobile = containerW < 768;

    if (nodes.length <= 1) {
      const targetScale = isMobile ? 0.92 : 1.0;
      const { topSafe, bottomSafe } = getSafeVerticalInsets(isMobile);
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerY = (bounds.minY + bounds.maxY) / 2;
      const safeMidY = topSafe + Math.max(containerH - topSafe - bottomSafe, 220) / 2;
      const minAllowedY = topSafe + (CARD_HEIGHT * targetScale) / 2 + 12 - bounds.minY * targetScale;
      // In vertical mode, position patriarch clearly below the floating search bar with generous space below for children
      const preferredY =
        layoutMode === 'vertical'
          ? Math.max(minAllowedY, topSafe + (CARD_HEIGHT * targetScale) / 2 + (isMobile ? 28 : 42))
          : Math.max(minAllowedY, safeMidY - centerY * targetScale);

      setScale(targetScale);
      setPosition({
        x: containerW / 2 - centerX * targetScale,
        y: preferredY
      });
    } else {
      handleFitView();
    }
    setFocusedMemberId(null);
  }, [nodes.length, bounds, layoutMode, handleFitView, getSafeVerticalInsets]);

  // Smooth Auto-Framing: centers on initial mount, layout mode switch, and whenever a branch is expanded
  useEffect(() => {
    if (layoutMode === 'flow' || nodes.length === 0) {
      prevLayoutModeRef.current = layoutMode;
      return;
    }

    const container = containerRef.current;
    const containerW = container?.clientWidth || window.innerWidth;
    const containerH = container?.clientHeight || window.innerHeight;
    const isMobile = containerW < 768;
    const { topSafe, bottomSafe } = getSafeVerticalInsets(isMobile);

    const getNodeScreenCoords = (n: HierarchyPointNode<TreeNodeData>) =>
      layoutMode === 'horizontal' ? { x: -n.y, y: n.x } : { x: n.x, y: n.y };

    // 0) Header Quick Search Focus (Auto-Expanded Ancestors -> Smooth Pan & Center on Target Card)
    const pendingSearchId = pendingSearchFocusIdRef.current;
    if (pendingSearchId) {
      const targetNode = nodes.find(n => n.data.member.id === pendingSearchId);
      if (targetNode) {
        pendingSearchFocusIdRef.current = null;
        hasCenteredInitialRef.current = true;
        prevLayoutModeRef.current = layoutMode;
        const pt = getNodeScreenCoords(targetNode);
        const optimalScale = isMobile ? 0.92 : 1.02;
        const safeMidY = topSafe + Math.max(containerH - topSafe - bottomSafe, 220) / 2;
        triggerSmoothCamera();
        setScale(optimalScale);
        setPosition({
          x: containerW / 2 - pt.x * optimalScale,
          y: safeMidY - pt.y * optimalScale
        });
        return;
      }
    }

    // 1) Initial mount framing (places top patriarch card completely clear below floating search toolbar)
    if (!hasCenteredInitialRef.current) {
      hasCenteredInitialRef.current = true;
      const initialScale = isMobile ? 0.92 : 1.0;
      const centerX = (bounds.minX + bounds.maxX) / 2;
      const centerY = (bounds.minY + bounds.maxY) / 2;
      const usableH = Math.max(containerH - topSafe - bottomSafe, 220);
      const safeMidY = topSafe + usableH / 2;
      const minAllowedY = topSafe + (CARD_HEIGHT * initialScale) / 2 + 16 - bounds.minY * initialScale;
      const initialY =
        layoutMode === 'vertical'
          ? Math.max(minAllowedY, topSafe + (CARD_HEIGHT * initialScale) / 2 + (isMobile ? 28 : 42))
          : Math.max(minAllowedY, safeMidY - centerY * initialScale);

      setScale(initialScale);
      setPosition({
        x: containerW / 2 - centerX * initialScale,
        y: initialY
      });
      prevLayoutModeRef.current = layoutMode;
      return;
    }

    // 2) Layout mode switched (horizontal <-> vertical)
    if (prevLayoutModeRef.current !== layoutMode) {
      prevLayoutModeRef.current = layoutMode;
      triggerSmoothCamera();
      handleResetView();
      return;
    }

    // 3) User triggered Expand All / Collapse to Gen 2 / Individual Node Expand
    const pendingId = pendingFocusExpandIdRef.current;
    if (!pendingId) return;
    pendingFocusExpandIdRef.current = null;

    if (pendingId === '__FIT_ALL__') {
      triggerSmoothCamera();
      handleFitView();
      return;
    }

    if (pendingId === '__RESET_ROOT__') {
      handleResetView();
      return;
    }

    // Frame the newly expanded parent together with its direct children inside the safe viewport
    const parentNode = nodes.find(n => n.data.id === pendingId);
    if (!parentNode) return;
    const childNodes = nodes.filter(n => n.parent?.data.id === pendingId);
    const focusGroup = [parentNode, ...childNodes];

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    focusGroup.forEach(n => {
      const pt = getNodeScreenCoords(n);
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    });

    minX -= CARD_WIDTH / 2 + 40;
    maxX += CARD_WIDTH / 2 + 40;
    minY -= CARD_HEIGHT / 2 + 24;
    maxY += CARD_HEIGHT / 2 + 30;

    const boxW = Math.max(maxX - minX, CARD_WIDTH);
    const boxH = Math.max(maxY - minY, CARD_HEIGHT);

    const usableW = Math.max(containerW - 28, 240);
    const usableH = Math.max(containerH - topSafe - bottomSafe, 220);

    const fitScale = Math.min(usableW / boxW, usableH / boxH);
    const targetScale = Math.min(Math.max(Math.min(scale, fitScale), 0.42), 1.05);

    const boxCenterX = (minX + maxX) / 2;
    const boxCenterY = (minY + maxY) / 2;
    const safeMidY = topSafe + usableH / 2;

    let targetY = safeMidY - boxCenterY * targetScale;
    const groupTopScreenY = minY * targetScale + targetY;
    if (groupTopScreenY < topSafe) {
      targetY += topSafe - groupTopScreenY;
    }

    setScale(targetScale);
    setPosition({
      x: containerW / 2 - boxCenterX * targetScale,
      y: targetY
    });
  }, [nodes, bounds, layoutMode, scale, handleFitView, handleResetView, triggerSmoothCamera, getSafeVerticalInsets]);

  // Center on first search match whenever searchQuery changes
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      if (lastCenteredSearchRef.current) {
        lastCenteredSearchRef.current = '';
      }
      return;
    }
    if (trimmed === lastCenteredSearchRef.current || layoutMode === 'flow' || searchMatchIds.size === 0) return;

    const firstMatchId = Array.from(searchMatchIds)[0];
    const node = nodes.find(n => n.data.member.id === firstMatchId);
    if (!node) return;

    lastCenteredSearchRef.current = trimmed;
    const pt = layoutMode === 'horizontal' ? { x: -node.y, y: node.x } : { x: node.x, y: node.y };
    const containerW = containerRef.current?.clientWidth || window.innerWidth;
    const containerH = containerRef.current?.clientHeight || window.innerHeight;
    setPosition({
      x: containerW / 2 - pt.x * scale,
      y: containerH / 2 - pt.y * scale
    });
  }, [searchQuery, searchMatchIds, nodes, layoutMode, scale]);

  // Jump to specific member and center canvas
  const handleCenterOnMember = (memberId: string) => {
    const node = nodes.find(n => n.data.member.id === memberId);
    if (!node) return;

    let targetX = 0;
    let targetY = 0;
    if (layoutMode === 'horizontal') {
      targetX = -node.y;
      targetY = node.x;
    } else {
      targetX = node.x;
      targetY = node.y;
    }

    const containerW = containerRef.current?.clientWidth || window.innerWidth;
    const containerH = containerRef.current?.clientHeight || window.innerHeight;

    setPosition({
      x: containerW / 2 - targetX * scale,
      y: containerH / 2 - targetY * scale
    });
    setFocusedMemberId(memberId);
  };

  // Group by generation for the flow view (respects Subtree Focus Mode when active)
  const generationTiers = useMemo(() => {
    const tiers: Record<number, FamilyMember[]> = {};
    let maxGen = 1;
    members.forEach(m => {
      if (subtreeMemberIds && !subtreeMemberIds.has(m.id)) return;
      const g = m.generation || 1;
      if (g > maxGen) maxGen = g;
      if (!tiers[g]) tiers[g] = [];
      tiers[g].push(m);
    });
    return { tiers, maxGen };
  }, [members, subtreeMemberIds]);

  const getGenerationLabel = (gen: number) => {
    switch (gen) {
      case 1:
        return 'الجيل الأول: الجد المؤسس وكبار الأعيان';
      case 2:
        return 'الجيل الثاني: الأبناء وأعلام العائلة';
      case 3:
        return 'الجيل الثالث: الأحفاد والوجهاء';
      case 4:
        return 'الجيل الرابع: جيل الكفاءات المعاصرة';
      case 5:
        return 'الجيل الخامس: الشباب والنشء المبارك';
      default:
        return `الجيل ${gen}`;
    }
  };

  const hasActiveFilters =
    selectedBranch !== 'all' ||
    subFamilyFilter !== 'all' ||
    genderFilter !== 'all' ||
    statusFilter !== 'all' ||
    searchQuery.trim().length > 0;

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedBranch('all');
    setSubFamilyFilter('all');
    setGenderFilter('all');
    setStatusFilter('all');
  };

  return (
    <div
      className={`relative w-full h-[calc(100dvh-60px)] md:h-[calc(100dvh-72px)] min-h-[460px] overflow-hidden bg-[#f8fafc] flex flex-col font-sans select-none ${
        isFullscreen ? 'fixed inset-0 z-50 h-[100dvh]' : ''
      }`}
    >
      {/* ---------------------------------------------------- */}
      {/* Top Floating Glass Navigation & Kinship Toolbar */}
      {/* ---------------------------------------------------- */}
      <div
        ref={toolbarRef}
        className="absolute top-2.5 sm:top-3 right-2.5 left-2.5 sm:right-3 sm:left-3 z-30 flex flex-col gap-2 pointer-events-none"
      >
        <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2">
          
          {/* Search Bar & Primary Filters */}
          <div className="pointer-events-auto flex items-center gap-1.5 glass-panel p-1.5 rounded-2xl shadow-md border border-slate-200/90 flex-1 min-w-0 max-w-xl">
            <div className="relative flex-1 min-w-[120px] sm:min-w-[200px]">
              <Search className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-sky-600 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث بالاسم لتتبع النسب..."
                className="w-full min-h-[40px] sm:min-h-[34px] bg-slate-50 border border-slate-300 rounded-xl pr-8 pl-7 py-1.5 text-sm sm:text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:bg-white focus:border-sky-500 shadow-xs"
              />
              {searchQuery && (
                <button
                  type="button"
                  aria-label="مسح البحث"
                  onClick={() => setSearchQuery('')}
                  className="absolute left-1.5 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg text-slate-400 hover:text-slate-700 flex items-center justify-center text-xs"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Desktop Filters */}
            <div className="hidden sm:flex items-center gap-1.5">
              {/* Sub-Family Lineage Selector */}
              <select
                value={subFamilyFilter}
                onChange={(e) => setSubFamilyFilter(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-sky-900 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none font-semibold cursor-pointer shadow-xs"
                title="تصفية حسب وسم العائلة الفرعية"
              >
                <option value="all">كافة الوسوم الفرعية</option>
                <option value="albuhasson">وسم: البوحسون</option>
                <option value="alnesf">وسم: النصف</option>
                <option value="aldarwish">وسم: الدرويش</option>
                <option value="alazraq">وسم: الأزرق</option>
                <option value="jaber">وسم: آل جابر</option>
                <option value="nawasir">وسم: النواصر</option>
              </select>

              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="bg-slate-50 border border-slate-300 text-slate-800 text-xs rounded-xl px-2.5 py-1.5 focus:outline-none shadow-xs"
              >
                <option value="all">كافة الفروع</option>
                {branches.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>

              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as any)}
                className="bg-slate-50 border border-slate-300 text-slate-800 text-xs rounded-xl px-2 py-1.5 focus:outline-none shadow-xs"
              >
                <option value="all">الكل</option>
                <option value="male">الذكور</option>
                <option value="female">الإناث</option>
              </select>
            </div>

            {/* Mobile Filter Toggle */}
            <button
              type="button"
              onClick={() => setShowFiltersModal(!showFiltersModal)}
              aria-label="تصفية الفروع والحالات"
              aria-expanded={showFiltersModal}
              className={`sm:hidden relative min-h-[42px] min-w-[42px] rounded-xl glass-btn flex items-center justify-center shrink-0 transition-colors ${
                showFiltersModal || hasActiveFilters ? 'border-sky-400 bg-sky-50 text-sky-700' : 'text-slate-700'
              }`}
              title="تصفية الفروع والحالات"
            >
              <SlidersHorizontal className="w-4 h-4 text-sky-600" />
              {hasActiveFilters && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-sky-600" />
              )}
            </button>
          </div>

          {/* Diagram Layout Mode & Zoom Controls */}
          <div className="pointer-events-auto flex items-center gap-1 sm:gap-1.5 glass-panel p-1.5 rounded-2xl shadow-md border border-slate-200/90 shrink-0">
            
            {/* Diagram Mode Switcher (Cupertino Segmented Control) */}
            <div className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200 shadow-xs">
              <button
                type="button"
                onClick={() => {
                  triggerSmoothCamera();
                  setLayoutMode('horizontal');
                }}
                className={`min-h-[38px] sm:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap ${
                  layoutMode === 'horizontal'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="مخطط النسب الأفقي المتسلسل (من اليمين إلى اليسار)"
              >
                <Compass className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-sky-600" />
                <span className="hidden sm:inline">أفقي</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerSmoothCamera();
                  setLayoutMode('vertical');
                }}
                className={`min-h-[38px] sm:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap ${
                  layoutMode === 'vertical'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="مخطط النسب العمودي المتفرع (من الأعلى للأسفل)"
              >
                <GitBranch className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-teal-600" />
                <span className="hidden sm:inline">عمودي</span>
              </button>

              <button
                type="button"
                onClick={() => setLayoutMode('flow')}
                className={`min-h-[38px] sm:min-h-0 flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 text-xs rounded-lg transition-all whitespace-nowrap ${
                  layoutMode === 'flow'
                    ? 'bg-white text-slate-900 font-bold shadow-xs border border-slate-200'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
                title="قائمة الأجيال المتسلسلة (للجوال)"
              >
                <LayoutGrid className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-600" />
                <span className="hidden sm:inline">الأجيال</span>
              </button>
            </div>

            {/* Fullscreen Toggle */}
            <button
              type="button"
              onClick={() => setIsFullscreen(!isFullscreen)}
              title={isFullscreen ? 'تصغير الشاشة' : 'ملء الشاشة الكاملة'}
              aria-label={isFullscreen ? 'تصغير الشاشة' : 'ملء الشاشة الكاملة'}
              className="w-10 h-10 sm:w-8 sm:h-8 rounded-xl bg-white/95 border border-slate-200/90 shadow-xs flex items-center justify-center text-slate-700 hover:text-slate-900 active:scale-95 transition-all"
            >
              {isFullscreen ? <Shrink className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-500" /> : <Expand className="w-4 h-4 sm:w-3.5 sm:h-3.5" />}
            </button>

            {/* Export as Image Button */}
            {onOpenExportImage && (
              <button
                type="button"
                onClick={onOpenExportImage}
                title="تصدير شجرة العائلة كصورة (PNG) عالي الجودة للطباعة أو المشاركة"
                aria-label="تصدير كصورة"
                className="min-h-[40px] sm:min-h-0 h-10 sm:h-8 px-2.5 rounded-xl text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 flex items-center gap-1.5 transition-all active:scale-95 shadow-xs whitespace-nowrap"
              >
                <FileImage className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-600" />
                <span className="hidden sm:inline">تصدير كصورة</span>
              </button>
            )}
          </div>
        </div>

        {/* Mobile Filter Dropdown */}
        {showFiltersModal && (
          <div className="sm:hidden pointer-events-auto bg-white/98 p-3 rounded-2xl border border-slate-200 shadow-xl grid grid-cols-2 gap-2 animate-in fade-in duration-150">
            <div>
              <label className="text-[10px] text-slate-500 block mb-1">الفرع العائلي:</label>
              <select
                value={selectedBranch}
                onChange={(e) => setSelectedBranch(e.target.value)}
                className="w-full bg-slate-50 border border-slate-300 text-slate-800 text-xs rounded-xl p-2 focus:outline-none"
              >
                <option value="all">كافة الفروع</option>
                {branches.map(b => (
                  <option key={b} value={b}>{b}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-[10px] text-slate-500 block mb-1">الجنس:</label>
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as any)}
                className="w-full bg-slate-50 border border-slate-300 text-slate-800 text-xs rounded-xl p-2 focus:outline-none"
              >
                <option value="all">الكل</option>
                <option value="male">الذكور</option>
                <option value="female">الإناث</option>
              </select>
            </div>
            <div className="col-span-2 pt-1 border-t border-slate-100">
              <label className="text-[10px] text-slate-500 block mb-1">وسم العائلة الفرعية:</label>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => setSubFamilyFilter('all')}
                  className={`flex-1 min-h-[38px] py-1 rounded-xl text-xs font-semibold border ${
                    subFamilyFilter === 'all'
                      ? 'bg-sky-600 border-sky-600 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700'
                  }`}
                >
                  الكل
                </button>
                <button
                  type="button"
                  onClick={() => setSubFamilyFilter('jaber')}
                  className={`flex-1 min-h-[38px] py-1 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 ${
                    subFamilyFilter === 'jaber'
                      ? 'bg-amber-500 border-amber-400 text-slate-950 shadow-xs'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  <Crown className="w-3 h-3" />
                  <span>آل جابر</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubFamilyFilter('nawasir')}
                  className={`flex-1 min-h-[38px] py-1 rounded-xl text-xs font-bold border flex items-center justify-center gap-1 ${
                    subFamilyFilter === 'nawasir'
                      ? 'bg-teal-600 border-teal-500 text-white shadow-xs'
                      : 'bg-teal-50 border-teal-200 text-teal-900'
                  }`}
                >
                  <Shield className="w-3 h-3" />
                  <span>النواصر</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Subtree Focus Mode Top Alert Banner */}
        {subtreeRootMember && (
          <div className="pointer-events-auto bg-white/95 backdrop-blur-xl px-3.5 sm:px-4 py-2.5 rounded-2xl border border-sky-300 shadow-lg flex flex-wrap items-center justify-between gap-2.5 max-w-4xl mx-auto w-full animate-in fade-in duration-200">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-600 to-teal-600 text-white flex items-center justify-center shrink-0 shadow-xs">
                <Focus className="w-4 h-4" />
              </span>
              <div className="min-w-0 flex items-center gap-2 flex-wrap">
                <span className="text-xs sm:text-sm font-semibold text-slate-600">
                  تعرض حالياً فرع:
                </span>
                <span className="text-xs sm:text-sm font-extrabold text-slate-900 truncate">
                  {subtreeRootMember.full_name}
                </span>
                {(() => {
                  const subCounts = descendantsCountMap.get(subtreeRootMember.id);
                  if (!subCounts || subCounts.total === 0) return null;
                  return (
                    <span className="text-[10.5px] font-bold px-2 py-0.5 rounded-lg bg-sky-50 text-sky-800 border border-sky-200 tabular-nums shrink-0">
                      {subCounts.total} من الذرية
                    </span>
                  );
                })()}
              </div>
            </div>

            {onClearSubtreeFocus && (
              <button
                type="button"
                onClick={onClearSubtreeFocus}
                className="px-3.5 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center gap-1.5 shadow-sm transition-all active:scale-95 shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>العودة للشجرة الكاملة</span>
              </button>
            )}
          </div>
        )}

        {/* Active Lineage Breadcrumb Ribbon */}
        {activeLineageChain.length > 0 && (
          <div className="pointer-events-auto bg-white/95 backdrop-blur-md px-3 sm:px-4 py-2 rounded-2xl border border-amber-300 shadow-md flex items-center justify-between gap-2 max-w-4xl mx-auto overflow-hidden animate-in fade-in duration-200">
            <div className="flex items-center gap-1.5 shrink-0 text-amber-800 text-xs font-bold">
              <Sparkles className="w-3.5 h-3.5 text-amber-600" />
              <span className="hidden sm:inline">عمود النسب:</span>
            </div>
            <div className="flex items-center gap-1 overflow-x-auto no-scrollbar text-xs flex-1">
              {activeLineageChain.map((item, idx) => {
                const isTarget = idx === activeLineageChain.length - 1;
                return (
                  <React.Fragment key={item.id}>
                    <button
                      onClick={() => {
                        triggerSmoothCamera();
                        handleCenterOnMember(item.id);
                        onSelectMember(item);
                      }}
                      className={`px-2 py-1 rounded-lg whitespace-nowrap transition-colors flex items-center gap-1 ${
                        isTarget
                          ? 'bg-amber-600 text-white font-bold shadow-xs'
                          : 'text-slate-700 hover:text-slate-900 hover:bg-slate-100'
                      }`}
                    >
                      <span>{getFirstNameOnly(item.full_name)}</span>
                      {isTarget && (
                        <span className="text-[10px] text-amber-100 font-normal">
                          (G{item.generation})
                        </span>
                      )}
                    </button>
                    {idx < activeLineageChain.length - 1 && (
                      <span className="text-amber-700 font-bold text-[10px] font-mono">
                        {idx === activeLineageChain.length - 2 && activeLineageChain[activeLineageChain.length - 1].gender === 'female' ? 'بنت' : 'بن'}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </div>
            {focusedMember && (
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onSelectMember(focusedMember)}
                  className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 border border-sky-200 text-sky-800 text-[11px] font-bold whitespace-nowrap transition-colors"
                >
                  عرض السجل
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFocusedMemberId(null);
                    setHoveredMemberId(null);
                  }}
                  title="إلغاء تمييز المسار"
                  className="w-7 h-7 rounded-lg hover:bg-slate-100 text-slate-400 hover:text-slate-700 flex items-center justify-center transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* ---------------------------------------------------- */}
      {/* GRAPHICAL CANVAS: D3-Hierarchy Kinship Engine (Horizontal/Vertical) */}
      {/* ---------------------------------------------------- */}
      {layoutMode !== 'flow' ? (
        <div
          ref={containerRef}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onTouchCancel={handleTouchEnd}
          className={`w-full h-full flex-1 cursor-grab select-none relative touch-none overscroll-none overflow-hidden ${
            isDragging ? 'cursor-grabbing' : ''
          }`}
        >
          {/* Eye-Comfort Pure Restful Light Canvas (No harsh dots) */}
          <div className="absolute inset-0 bg-[#f8fafc] pointer-events-none" />
          <div
            className="absolute inset-0 opacity-30 pointer-events-none"
            style={{
              backgroundImage: `linear-gradient(to right, #cbd5e1 1px, transparent 1px), linear-gradient(to bottom, #cbd5e1 1px, transparent 1px)`,
              backgroundSize: '48px 48px'
            }}
          />

          {/* Empty State if active filters yield zero visible nodes */}
          {nodes.length === 0 && (
            <div className="absolute inset-0 z-20 flex items-center justify-center p-6 pointer-events-auto">
              <div className="glass-panel rounded-3xl p-6 max-w-sm w-full text-center space-y-3 border border-slate-200 shadow-lg">
                <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto text-sky-600">
                  <Search className="w-5 h-5" />
                </div>
                <h3 className="text-base font-extrabold text-slate-900">
                  لا توجد نتائج مطابقة حالياً
                </h3>
                <p className="text-xs text-slate-600 leading-relaxed">
                  لم نجد أفراداً يطابقون خيارات التصفية الحالية. يمكنك إعادة ضبط الفلاتر لعرض المشجرة بالكامل.
                </p>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95"
                  >
                    <RotateCcw className="w-4 h-4" />
                    <span>إعادة ضبط البحث والفلاتر</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Canvas SVG and Nodes Layer (GPU-Composited translate3d) */}
          <div
            ref={canvasLayerRef}
            style={{
              transform: `translate3d(${position.x}px, ${position.y}px, 0) scale(${scale})`,
              transformOrigin: '0 0',
              willChange: isDragging || isTouchInteracting ? 'transform' : 'auto',
              transition:
                isDragging || isTouchInteracting
                  ? 'none'
                  : isCameraAnimating
                  ? 'transform 0.52s cubic-bezier(0.16, 1, 0.3, 1)'
                  : 'transform 0.22s cubic-bezier(0.16, 1, 0.3, 1)'
            }}
            className="absolute top-0 left-0 w-full h-full pointer-events-auto"
          >
            {/* SVG Connecting Cables Layer */}
            <svg
              className="absolute overflow-visible pointer-events-none"
              style={{
                left: 0,
                top: 0,
                width: '100%',
                height: '100%'
              }}
            >
              <defs>
                {/* Glow Filter for Active Lineage */}
                <filter id="goldGlow" x="-20%" y="-20%" width="140%" height="140%">
                  <feDropShadow dx="0" dy="1" stdDeviation="2.5" floodColor="#d97706" floodOpacity="0.5" />
                </filter>
                <linearGradient id="activeGradient" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#d97706" />
                  <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
              </defs>

              {/* Generational Guide Ribbons (Clean Light Lanes) */}
              {layoutMode === 'vertical' && distinctGenerations.map(gen => {
                const tierY = (gen - 1) * LEVEL_HEIGHT;
                const leftX = bounds.minX - 350;
                const rightX = bounds.maxX + 350;
                return (
                  <g key={`gen-guide-${gen}`} className="pointer-events-none opacity-60">
                    <line
                      x1={leftX}
                      y1={tierY}
                      x2={rightX}
                      y2={tierY}
                      stroke="#cbd5e1"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      strokeOpacity={0.8}
                    />
                    <rect
                      x={rightX - 110}
                      y={tierY - 12}
                      width={100}
                      height={24}
                      rx={12}
                      fill="#ffffff"
                      stroke="#cbd5e1"
                      strokeWidth={1}
                    />
                    <text
                      x={rightX - 60}
                      y={tierY + 4}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize={11}
                      fontWeight="bold"
                      fontFamily="Cairo, sans-serif"
                    >
                      الجيل {gen}
                    </text>
                  </g>
                );
              })}

              {layoutMode === 'horizontal' && distinctGenerations.map(gen => {
                const tierX = -((gen - 1) * LEVEL_WIDTH);
                const topY = bounds.minY - 200;
                const bottomY = bounds.maxY + 200;
                return (
                  <g key={`gen-guide-h-${gen}`} className="pointer-events-none opacity-60">
                    <line
                      x1={tierX}
                      y1={topY}
                      x2={tierX}
                      y2={bottomY}
                      stroke="#cbd5e1"
                      strokeWidth={1.5}
                      strokeDasharray="4 4"
                      strokeOpacity={0.8}
                    />
                    <rect
                      x={tierX - 45}
                      y={topY - 26}
                      width={90}
                      height={22}
                      rx={11}
                      fill="#ffffff"
                      stroke="#cbd5e1"
                      strokeWidth={1}
                    />
                    <text
                      x={tierX}
                      y={topY - 11}
                      textAnchor="middle"
                      fill="#475569"
                      fontSize={11}
                      fontWeight="bold"
                      fontFamily="Cairo, sans-serif"
                    >
                      الجيل {gen}
                    </text>
                  </g>
                );
              })}

              {/* Draw All D3-Hierarchy Links (Refined High-Legibility Cables with Highlighted Lineage Path) */}
              {links.map((link, idx) => {
                const isAncestorLink =
                  ancestorIds.has(link.target.id) || (link.target.id === activeId && ancestorIds.has(link.source.id));
                const isDescendantLink =
                  descendantIds.has(link.target.id) || (link.source.id === activeId && descendantIds.has(link.target.id));
                const isActiveLink = isAncestorLink || isDescendantLink;
                const hasActiveFocus = Boolean(activeId);

                const pathData = generateLinkPath(link);

                return (
                  <g key={`${link.source.id}-${link.target.id}-${idx}`}>
                    {/* Warm outer halo on highlighted paternal lineage path */}
                    {isAncestorLink && (
                      <path
                        d={pathData}
                        fill="none"
                        stroke="#f59e0b"
                        strokeWidth={7.5}
                        strokeOpacity={0.25}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {/* Main Lineage Cable */}
                    <path
                      d={pathData}
                      fill="none"
                      stroke={isAncestorLink ? '#d97706' : isDescendantLink ? '#0d9488' : '#64748b'}
                      strokeWidth={isAncestorLink ? 3.8 : isDescendantLink ? 3.2 : 2.1}
                      strokeOpacity={isActiveLink ? 1 : hasActiveFocus ? 0.32 : 0.72}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      filter={isAncestorLink ? 'url(#goldGlow)' : undefined}
                      className="transition-all duration-300"
                    />

                    {/* Animated Pulses on Active Lineage Path */}
                    {isActiveLink && (
                      <path
                        d={pathData}
                        fill="none"
                        stroke={isAncestorLink ? '#fbbf24' : '#2dd4bf'}
                        strokeWidth={2}
                        strokeDasharray="6 8"
                        className="animate-pulse"
                      />
                    )}

                    {/* Source Anchor Dot (Exit from parent card edge) */}
                    <circle
                      cx={link.sourceX}
                      cy={link.sourceY}
                      r={isActiveLink ? 4.5 : 3.5}
                      fill={isActiveLink ? '#d97706' : '#0284c7'}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      className="transition-all duration-300"
                    />

                    {/* Target Junction Dot (Entry into child card edge) */}
                    <circle
                      cx={link.targetX}
                      cy={link.targetY}
                      r={isActiveLink ? 4.5 : 3.5}
                      fill={isActiveLink ? '#d97706' : '#64748b'}
                      stroke="#ffffff"
                      strokeWidth={1.5}
                      className="transition-all duration-300"
                    />
                  </g>
                );
              })}
            </svg>

            {/* Render Member Node Cards */}
            {nodes.map(node => {
              const member = node.data.member;
              const counts = descendantsCountMap.get(member.id) || { direct: 0, total: 0 };
              const hasChildren = counts.direct > 0;
              const isCollapsed = hasChildren && !effectiveExpandedIds.has(member.id);
              const isMatch = searchMatchIds.has(member.id);
              const isTarget = activeId === member.id;
              const isAncestor = ancestorIds.has(member.id);
              const isDescendant = descendantIds.has(member.id);
              const kinshipTag = getKinshipLabel(member.id);

              const isMale = member.gender === 'male';
              const isRootNode = subtreeRootMember ? member.id === subtreeRootMember.id : !member.father_id;
              const displayCardName = getTreeCardDisplayName(member);
              const firstLetter = displayCardName.trim().charAt(0) || 'ب';

              let posX = 0;
              let posY = 0;
              if (layoutMode === 'horizontal') {
                posX = -node.y;
                posY = node.x;
              } else {
                posX = node.x;
                posY = node.y;
              }

              return (
                <div
                  key={node.data.id}
                  style={{
                    position: 'absolute',
                    left: `${posX}px`,
                    top: `${posY}px`,
                    transform: 'translate(-50%, -50%)',
                    width: `${CARD_WIDTH}px`
                  }}
                  onMouseEnter={() => setHoveredMemberId(member.id)}
                  onMouseLeave={() => setHoveredMemberId(null)}
                  onClick={() => {
                    if (suppressNextClickRef.current) {
                      suppressNextClickRef.current = false;
                      return;
                    }
                    setFocusedMemberId(member.id);
                    onSelectMember(member);
                  }}
                  className={`node-card group cursor-pointer transition-all duration-300 ${
                    isTarget ? 'scale-105 z-20' : 'hover:scale-102 z-10'
                  }`}
                >
                  {/* Kinship Relationship Label */}
                  {kinshipTag && (
                    <div className="absolute -top-3.5 right-4 z-20">
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-500 text-slate-950 shadow-md flex items-center gap-1 border border-amber-300">
                        <Sparkles className="w-2.5 h-2.5" />
                        <span>{kinshipTag}</span>
                      </span>
                    </div>
                  )}

                  {/* Folded Stack Silhouette (Subtle depth indicator showing hidden descendants) */}
                  {isCollapsed && (
                    <div
                      aria-hidden="true"
                      className={`absolute inset-0 rounded-2xl border pointer-events-none transition-transform ${
                        layoutMode === 'horizontal'
                          ? '-translate-x-1.5 translate-y-1.5'
                          : 'translate-y-1.5 scale-[0.97]'
                      } ${
                        isMale
                          ? 'bg-sky-50/90 border-sky-200/90'
                          : 'bg-rose-50/90 border-rose-200/90'
                      }`}
                    />
                  )}

                  {/* Outgoing Branch Continuation Stub & Tactile +N Handle */}
                  {isCollapsed && (
                    <button
                      type="button"
                      onClick={(e) => handleToggleCollapse(member.id, e)}
                      aria-label={`فتح ذرية ${member.full_name} (${counts.direct} مباشر)`}
                      title={`يوجد ${counts.direct} أبناء (${counts.total} ذرية) — اضغط للفتح`}
                      className={`absolute z-30 min-w-[44px] min-h-[44px] flex items-center justify-center group/stub focus:outline-none ${
                        layoutMode === 'horizontal'
                          ? '-left-8 top-1/2 -translate-y-1/2'
                          : '-bottom-8 left-1/2 -translate-x-1/2 flex-col'
                      }`}
                    >
                      {layoutMode === 'horizontal' ? (
                        <div className="flex items-center">
                          <span className="h-7 px-2 rounded-full bg-sky-600 group-hover/stub:bg-sky-700 text-white shadow-md border-2 border-white flex items-center gap-0.5 text-[11px] font-bold tabular-nums transition-transform group-hover/stub:scale-105 active:scale-95">
                            <ChevronLeft className="w-3.5 h-3.5 -mr-0.5" />
                            <span>+{counts.direct}</span>
                          </span>
                          <span className="w-2.5 h-0.5 bg-sky-500" />
                        </div>
                      ) : (
                        <div className="flex flex-col items-center">
                          <span className="w-0.5 h-2.5 bg-sky-500" />
                          <span className="h-7 px-2.5 rounded-full bg-sky-600 group-hover/stub:bg-sky-700 text-white shadow-md border-2 border-white flex items-center gap-0.5 text-[11px] font-bold tabular-nums transition-transform group-hover/stub:scale-105 active:scale-95">
                            <span>+{counts.direct}</span>
                            <ChevronDown className="w-3.5 h-3.5 -ml-0.5" />
                          </span>
                        </div>
                      )}
                    </button>
                  )}

                  {/* Main Compact Card (First-Name + Subtle Family Branch Pill + Descendants Counter) */}
                  <div
                    className={`relative z-10 h-[116px] flex flex-col justify-between rounded-2xl px-3 py-2.5 text-right overflow-hidden transition-all duration-200 border ${
                      isMale
                        ? member.is_living
                          ? 'glass-card border-sky-200/95 hover:border-sky-500 shadow-[0_4px_16px_-4px_rgba(2,132,199,0.12)]'
                          : 'bg-slate-50/95 border-slate-300/90 hover:border-slate-400 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.08)]'
                        : member.is_living
                        ? 'glass-card-female border-rose-200/95 hover:border-rose-500 shadow-[0_4px_16px_-4px_rgba(225,29,72,0.1)]'
                        : 'bg-rose-50/55 border-rose-200/80 hover:border-rose-300 shadow-[0_4px_14px_-4px_rgba(15,23,42,0.07)]'
                    } ${
                      isTarget
                        ? 'ring-2 ring-amber-500 shadow-[0_0_28px_rgba(217,119,6,0.34)] border-amber-500'
                        : isAncestor
                        ? 'ring-2 ring-amber-400 shadow-[0_0_20px_rgba(217,119,6,0.22)] border-amber-400'
                        : isDescendant
                        ? 'ring-2 ring-teal-500 shadow-[0_0_20px_rgba(13,148,136,0.2)] border-teal-500'
                        : isMatch
                        ? 'ring-2 ring-sky-400 border-sky-500 shadow-[0_0_20px_rgba(2,132,199,0.22)]'
                        : ''
                    }`}
                  >
                    {/* Subtle Top Identity Accent Hairline */}
                    <div
                      aria-hidden="true"
                      className={`absolute top-0 inset-x-0 h-[3px] ${
                        isRootNode
                          ? 'bg-gradient-to-l from-amber-500 via-sky-500 to-amber-500'
                          : !member.is_living
                          ? 'bg-slate-300'
                          : isMale
                          ? 'bg-sky-500/80'
                          : 'bg-rose-400/85'
                      }`}
                    />

                    {/* Header: Compact Emblem + Crisp First Name + Subtle Branch Pill */}
                    <div className="flex items-start gap-2.5 pt-0.5">
                      {/* Avatar or Emblem */}
                      <div className="shrink-0 relative mt-0.5">
                        {isMale ? (
                          <MemberAvatarImg
                            src={member.avatar_url}
                            alt={member.full_name}
                            imgClassName="w-9 h-9 rounded-xl object-cover border border-sky-200 shadow-xs"
                            fallback={
                              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-sky-50 to-sky-100/90 border border-sky-200 flex items-center justify-center text-sky-800 font-extrabold text-sm shadow-xs">
                                {firstLetter}
                              </div>
                            }
                          />
                        ) : (
                          /* Female dignified crest badge (Strictly NO photo) */
                          <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center shadow-xs">
                            <FemaleHeritageBadge size={22} />
                          </div>
                        )}

                        <span
                          className={`absolute -bottom-1 -left-1 text-[8.5px] font-mono px-1 rounded font-bold shadow-xs ${
                            isMale
                              ? 'bg-white text-sky-800 border border-sky-200'
                              : 'bg-white text-rose-800 border border-rose-200'
                          }`}
                        >
                          G{member.generation || 1}
                        </span>
                      </div>

                      {/* First Name + Subtle Family Branch Badge + Calm Status */}
                      <div className="flex-1 min-w-0">
                        <h3
                          className={`font-extrabold text-slate-900 leading-tight truncate ${
                            isRootNode ? 'text-[14px]' : 'text-[15px]'
                          }`}
                          title={member.full_name}
                        >
                          {displayCardName}
                        </h3>

                        {/* Subtle Family Branch Pill (Hidden on top-level family patriarch to avoid duplication) */}
                        {(() => {
                          const branchBadge = branchBadgeMap.get(member.id);
                          if (!branchBadge) return null;
                          return (
                            <div className="mt-1 flex">
                              <span
                                title={branchBadge.label}
                                className={`inline-block max-w-full truncate text-[9.5px] font-semibold leading-none px-1.5 py-0.5 rounded-md border ${branchBadge.toneClass}`}
                              >
                                {branchBadge.label}
                              </span>
                            </div>
                          );
                        })()}

                        <div className="flex items-center justify-between gap-1 text-[9.5px] leading-tight mt-1">
                          <span
                            className={`font-semibold truncate ${
                              member.is_living
                                ? isMale
                                  ? 'text-sky-700'
                                  : 'text-rose-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {member.is_living
                              ? isMale ? 'حفظه الله' : 'حفظها الله'
                              : isMale ? 'رحمه الله' : 'رحمها الله'}
                          </span>
                          {member.birth_date && (
                            <span className="text-slate-400 font-mono tabular-nums shrink-0 text-[9px]">
                              {member.birth_date}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Bottom Action Strip: Descendants Counter + Expand/Collapse */}
                    <div className="pt-1.5 border-t border-slate-100/90 flex items-center justify-between gap-1 text-[10px] text-slate-600">
                      {hasChildren ? (
                        <>
                          <span
                            className="flex items-center gap-1 text-[9.5px] font-semibold text-slate-600 tabular-nums truncate"
                            title={`${counts.direct} أبناء مباشرين · ${counts.total} إجمالي الذرية`}
                          >
                            <Users2 className="w-3 h-3 text-sky-600 shrink-0" />
                            <span>{counts.direct}</span>
                            {counts.total > counts.direct && (
                              <>
                                <span className="text-slate-300">·</span>
                                <span className="text-sky-700">{counts.total} ذرية</span>
                              </>
                            )}
                          </span>

                          <button
                            type="button"
                            onClick={(e) => handleToggleCollapse(member.id, e)}
                            className={`min-h-[24px] px-2 py-0.5 rounded-lg border flex items-center gap-1 text-[9.5px] font-bold active:scale-95 transition-all whitespace-nowrap shrink-0 ${
                              isCollapsed
                                ? 'bg-sky-50 hover:bg-sky-100 border-sky-300 text-sky-800 shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700'
                            }`}
                            title={isCollapsed ? 'فتح وعرض الذرية والأعقاب' : 'طي فروع الذرية'}
                          >
                            {isCollapsed ? (
                              <>
                                <Plus className="w-2.5 h-2.5 text-sky-600" />
                                <span>فتح</span>
                              </>
                            ) : (
                              <>
                                <Minimize2 className="w-2.5 h-2.5 text-slate-500" />
                                <span>طي</span>
                              </>
                            )}
                          </button>
                        </>
                      ) : (
                        <>
                          <span className="text-[9.5px] text-slate-400 truncate">
                            الجيل {member.generation || 1}
                          </span>
                          <span className="text-[10px] text-slate-500 flex items-center gap-1 group-hover:text-sky-600 shrink-0 font-medium">
                            <Eye className="w-3 h-3" />
                            <span>التفاصيل</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ---------------------------------------------------- */
        /* COMPACT GENERATIONAL FLOW VIEW (Mobile & Accessibility) */
        /* ---------------------------------------------------- */
        <div
          key="flow-view"
          className={`animate-apple-view w-full h-full flex-1 overflow-y-auto px-4 pb-28 max-w-5xl mx-auto space-y-8 ${
            subtreeRootMember ? 'pt-44 sm:pt-36' : 'pt-32 sm:pt-24'
          }`}
        >
          {(() => {
            const hasAnyFlowResult = Array.from({ length: generationTiers.maxGen }, (_, i) => i + 1).some(genNum => {
              const rawMembersInGen = generationTiers.tiers[genNum] || [];
              return rawMembersInGen.some(m => {
                if (selectedBranch !== 'all' && m.branch !== selectedBranch) return false;
                if (subFamilyFilter !== 'all' && !matchesSubFamilyFilter(m, subFamilyFilter, memberMap)) return false;
                if (genderFilter !== 'all' && m.gender !== genderFilter) return false;
                if (statusFilter === 'living' && !m.is_living) return false;
                if (statusFilter === 'deceased' && m.is_living) return false;
                if (searchQuery.trim() && !matchesArabic(m.full_name, searchQuery) && !matchesArabic(m.nickname, searchQuery)) return false;
                return true;
              });
            });

            if (!hasAnyFlowResult) {
              return (
                <div className="py-16 flex items-center justify-center">
                  <div className="glass-panel rounded-3xl p-6 max-w-sm w-full text-center space-y-3 border border-slate-200 shadow-sm">
                    <div className="w-12 h-12 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center mx-auto text-sky-600">
                      <Search className="w-5 h-5" />
                    </div>
                    <h3 className="text-base font-extrabold text-slate-900">
                      لا توجد نتائج مطابقة
                    </h3>
                    <p className="text-xs text-slate-600 leading-relaxed">
                      لم يتم العثور على أفراد يطابقون معايير البحث أو التصفية الحالية.
                    </p>
                    {hasActiveFilters && (
                      <button
                        type="button"
                        onClick={handleResetFilters}
                        className="min-h-[44px] w-full px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm transition-all active:scale-95"
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>إعادة ضبط الفلاتر</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            }
            return null;
          })()}

          {Array.from({ length: generationTiers.maxGen }, (_, i) => i + 1).map(genNum => {
            const rawMembersInGen = generationTiers.tiers[genNum] || [];

            const filteredMembers = rawMembersInGen.filter(m => {
              if (selectedBranch !== 'all' && m.branch !== selectedBranch) return false;
              if (subFamilyFilter !== 'all' && !matchesSubFamilyFilter(m, subFamilyFilter, memberMap)) return false;
              if (genderFilter !== 'all' && m.gender !== genderFilter) return false;
              if (statusFilter === 'living' && !m.is_living) return false;
              if (statusFilter === 'deceased' && m.is_living) return false;
              if (searchQuery.trim() && !matchesArabic(m.full_name, searchQuery) && !matchesArabic(m.nickname, searchQuery)) return false;
              return true;
            });

            if (filteredMembers.length === 0) return null;

            return (
              <section key={genNum} className="space-y-3">
                <div className="flex items-center justify-between border-b border-slate-200 pb-2">
                  <h3 className="text-sm sm:text-base font-bold text-slate-900">
                    {getGenerationLabel(genNum)}
                  </h3>
                  <span className="text-xs font-mono font-semibold text-sky-700 tabular-nums">
                    {filteredMembers.length} فرد
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  {filteredMembers.map(member => {
                    const isMale = member.gender === 'male';
                    const displayFlowName = getTreeCardDisplayName(member);
                    const flowCounts = descendantsCountMap.get(member.id) || { direct: 0, total: 0 };

                    return (
                      <div
                        key={member.id}
                        onClick={() => {
                          setFocusedMemberId(member.id);
                          onSelectMember(member);
                        }}
                        className={`rounded-2xl p-2.5 sm:p-3 cursor-pointer border text-right transition-all hover:scale-102 active:scale-98 bg-white shadow-xs ${
                          isMale ? 'border-sky-300 hover:border-sky-500' : 'border-rose-300 hover:border-rose-500'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <div className="shrink-0 relative">
                            {isMale ? (
                              <MemberAvatarImg
                                src={member.avatar_url}
                                alt={member.full_name}
                                imgClassName="w-9 h-9 rounded-xl object-cover border border-sky-300"
                                fallback={
                                  <div className="w-9 h-9 rounded-xl bg-sky-100 border border-sky-300 flex items-center justify-center text-sky-800 font-bold text-sm">
                                    {displayFlowName.charAt(0)}
                                  </div>
                                }
                              />
                            ) : (
                              <div className="w-9 h-9 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-center">
                                <FemaleHeritageBadge size={22} />
                              </div>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <h4 className="text-[15px] font-extrabold text-slate-900 truncate" title={member.full_name}>
                              {displayFlowName}
                            </h4>
                            {(() => {
                              const branchBadge = branchBadgeMap.get(member.id);
                              if (!branchBadge) return null;
                              return (
                                <div className="mt-0.5 flex">
                                  <span
                                    title={branchBadge.label}
                                    className={`inline-block max-w-full truncate text-[9.5px] font-semibold leading-none px-1.5 py-0.5 rounded-md border ${branchBadge.toneClass}`}
                                  >
                                    {branchBadge.label}
                                  </span>
                                </div>
                              );
                            })()}
                            <div className="flex items-center justify-between text-[10px] text-slate-500 mt-1 tabular-nums">
                              <span
                                className={`font-semibold ${
                                  member.is_living
                                    ? isMale
                                      ? 'text-sky-700'
                                      : 'text-rose-700'
                                    : 'text-slate-500'
                                }`}
                              >
                                {member.is_living
                                  ? isMale ? 'حفظه الله' : 'حفظها الله'
                                  : isMale ? 'رحمه الله' : 'رحمها الله'}
                              </span>
                              {flowCounts.direct > 0 ? (
                                <span className="flex items-center gap-1 text-sky-700 font-semibold shrink-0">
                                  <Users2 className="w-3 h-3 shrink-0" />
                                  <span>{flowCounts.direct}</span>
                                </span>
                              ) : (
                                member.birth_date && <span className="font-mono text-slate-400">{member.birth_date}</span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Unified Floating Glass Control Bar (Desktop & Mobile — Thumb-Reachable Zoom, Fit, Collapse Gen-2, Expand All, Orientation Toggle) */}
      {layoutMode !== 'flow' && (
        <aside
          aria-label="شريط التحكم العائم في الشجرة"
          className="absolute bottom-[78px] md:bottom-14 left-2.5 sm:left-4 z-30 flex flex-col gap-1 glass-panel p-1.5 rounded-2xl border border-slate-200/90 shadow-xl pointer-events-auto"
        >
          {/* Zoom In */}
          <button
            type="button"
            onClick={() => zoomAtPoint(scaleRef.current + 0.2)}
            title="تكبير الشجرة (Zoom In)"
            aria-label="تكبير الشجرة"
            className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-white/90 hover:bg-sky-50 border border-slate-200/90 hover:border-sky-300 flex items-center justify-center text-slate-700 hover:text-sky-700 active:scale-95 transition-all shadow-xs"
          >
            <ZoomIn className="w-4 h-4 text-sky-600" />
          </button>

          {/* Live Scale Reset (100%) */}
          <button
            type="button"
            onClick={() => zoomAtPoint(1.0)}
            title="إعادة مقياس العرض إلى 100%"
            aria-label="مقياس 100%"
            className="w-11 h-7 md:w-9 md:h-6 rounded-lg bg-sky-50/90 hover:bg-sky-100 text-[10px] font-mono font-bold text-sky-800 flex items-center justify-center border border-sky-200 active:scale-95 transition-all tabular-nums"
          >
            <span ref={zoomReadoutRef}>{Math.round(scale * 100)}%</span>
          </button>

          {/* Zoom Out */}
          <button
            type="button"
            onClick={() => zoomAtPoint(scaleRef.current - 0.2)}
            title="تصغير الشجرة (Zoom Out)"
            aria-label="تصغير الشجرة"
            className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-white/90 hover:bg-sky-50 border border-slate-200/90 hover:border-sky-300 flex items-center justify-center text-slate-700 hover:text-sky-700 active:scale-95 transition-all shadow-xs"
          >
            <ZoomOut className="w-4 h-4 text-sky-600" />
          </button>

          {/* Fit to Screen */}
          <button
            type="button"
            onClick={() => {
              triggerSmoothCamera();
              handleFitView();
            }}
            title="توسيط وملاءمة الشجرة للشاشة (Fit to Screen)"
            aria-label="توسيط الشجرة للشاشة"
            className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-sky-50/90 hover:bg-sky-100 border border-sky-200 flex items-center justify-center text-sky-700 active:scale-95 transition-all shadow-xs"
          >
            <Focus className="w-4 h-4 text-sky-600" />
          </button>

          <div className="w-full h-px bg-slate-200/90 my-0.5" />

          {/* Collapse All to Generation 2 */}
          <button
            type="button"
            onClick={handleCollapseToGen2}
            title="طيّ الفروع إلى الجيل الثاني"
            aria-label="طي الفروع إلى الجيل الثاني"
            className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-amber-50/90 hover:bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-800 active:scale-95 transition-all shadow-xs"
          >
            <Minimize2 className="w-4 h-4 text-amber-700" />
          </button>

          {/* Expand All Branches */}
          <button
            type="button"
            onClick={handleExpandAll}
            title="فتح كل فروع الشجرة (Expand All)"
            aria-label="فتح كل الفروع"
            className="w-11 h-11 md:w-9 md:h-9 rounded-xl bg-emerald-50/90 hover:bg-emerald-100 border border-emerald-200 flex items-center justify-center text-emerald-800 active:scale-95 transition-all shadow-xs"
          >
            <Maximize2 className="w-4 h-4 text-emerald-700" />
          </button>

          <div className="w-full h-px bg-slate-200/90 my-0.5" />

          {/* Smooth Orientation Switcher (Top-to-Bottom <-> Right-to-Left) */}
          <button
            type="button"
            onClick={handleToggleOrientation}
            title={
              layoutMode === 'horizontal'
                ? 'التبديل إلى الاتجاه العمودي (من الأعلى للأسفل)'
                : 'التبديل إلى الاتجاه الأفقي (من اليمين لليسار)'
            }
            aria-label="تبديل اتجاه عرض الشجرة"
            className={`w-11 h-11 md:w-9 md:h-9 rounded-xl border flex flex-col items-center justify-center gap-0.5 active:scale-95 transition-all shadow-xs ${
              layoutMode === 'vertical'
                ? 'bg-teal-600 text-white border-teal-500'
                : 'bg-white/95 hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
          >
            {layoutMode === 'horizontal' ? (
              <GitBranch className="w-4 h-4 text-teal-600" />
            ) : (
              <Compass className="w-4 h-4 text-white" />
            )}
          </button>
        </aside>
      )}

      {/* ---------------------------------------------------- */}
      {/* Floating Canvas Footer Status & Kinship Legend (Hidden on narrow mobile to maximize tree canvas & avoid bottom dock overlap) */}
      {/* ---------------------------------------------------- */}
      {layoutMode !== 'flow' && (
        <div className="hidden sm:flex absolute bottom-20 md:bottom-3 left-3 right-3 sm:left-4 sm:right-4 z-20 flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600 bg-white/95 backdrop-blur-md px-3.5 py-1.5 sm:py-2 rounded-2xl border border-slate-200/90 shadow-md pointer-events-none">
          <div className="flex items-center gap-2.5 sm:gap-3 overflow-x-auto no-scrollbar">
            <span className="flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
              <span className="text-sky-900 font-semibold">رجال (أحياء)</span>
            </span>
            <span className="flex items-center gap-1.5 hidden sm:flex shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />
              <span className="text-slate-600 font-medium">رجال (رحمه الله)</span>
            </span>
            <span className="flex items-center gap-1.5 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
              <span className="text-rose-900 font-semibold">نساء (أحياء)</span>
            </span>
            <span className="flex items-center gap-1.5 hidden sm:flex shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-purple-400" />
              <span className="text-purple-800 font-medium">نساء (رحمها الله)</span>
            </span>
            <span className="flex items-center gap-1.5 hidden md:flex border-r border-slate-200 pr-3 shrink-0">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              <span className="text-amber-800 font-bold">سلسلة النسب المتصلة</span>
            </span>
            <span className="flex items-center gap-1 hidden lg:flex shrink-0">
              <Flame className="w-3 h-3 text-orange-500" />
              <span className="text-orange-800 font-semibold">الدرويش</span>
            </span>
            <span className="flex items-center gap-1 hidden lg:flex shrink-0">
              <Waves className="w-3 h-3 text-sky-500" />
              <span className="text-sky-800 font-semibold">الأزرق</span>
            </span>
            <span className="flex items-center gap-1 hidden xl:flex shrink-0">
              <Crown className="w-3 h-3 text-amber-500" />
              <span className="text-amber-800 font-semibold">آل جابر</span>
            </span>
            <span className="flex items-center gap-1 hidden xl:flex shrink-0">
              <Shield className="w-3 h-3 text-teal-600" />
              <span className="text-teal-800 font-semibold">النواصر</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="text-slate-400 text-[10px] hidden md:inline">
              اسحب للتنقل · قرّب بأصبعين · انقر لفتح السجل
            </span>
            <span className="font-mono text-slate-700 text-xs bg-slate-100 px-2 py-0.5 rounded-lg border border-slate-200 font-semibold">
              {Math.round(scale * 100)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
