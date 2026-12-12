import { FamilyMember } from '../types/family';

const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

function formatGedcomToday(): string {
  const now = new Date();
  return `${now.getDate()} ${MONTHS[now.getMonth()]} ${now.getFullYear()}`;
}

function sanitizeLine(value: string): string {
  return value.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
}

/**
 * Formats a multi-line note in GEDCOM 5.5.1 using `1 NOTE` and `2 CONT` / `2 CONC`.
 */
function buildGedcomNoteLines(text: string): string[] {
  const clean = sanitizeLine(text);
  if (!clean) return [];

  const paragraphs = clean.split('\n');
  const output: string[] = [];

  paragraphs.forEach((paragraph, pIdx) => {
    // Keep lines under ~180 chars per GEDCOM 5.5.1 recommendation
    const maxLen = 180;
    if (paragraph.length <= maxLen) {
      output.push(`${pIdx === 0 ? '1 NOTE' : '2 CONT'} ${paragraph}`.trimEnd());
    } else {
      let offset = 0;
      let chunkIndex = 0;
      while (offset < paragraph.length) {
        const chunk = paragraph.slice(offset, offset + maxLen);
        if (pIdx === 0 && chunkIndex === 0) {
          output.push(`1 NOTE ${chunk}`);
        } else if (chunkIndex === 0) {
          output.push(`2 CONT ${chunk}`);
        } else {
          output.push(`2 CONC ${chunk}`);
        }
        offset += maxLen;
        chunkIndex++;
      }
    }
  });

  return output;
}

/**
 * Formats an Arabic name for GEDCOM `1 NAME Given /Surname/`
 */
function formatGedcomName(fullName: string): string {
  const trimmed = fullName.trim();
  if (!trimmed) return 'غير معروف /البوحسون/';
  if (trimmed.includes('البوحسون')) {
    const given = trimmed.replace(/\s*البوحسون\s*$/, '').trim();
    return `${given || trimmed} /البوحسون/`;
  }
  return `${trimmed} /البوحسون/`;
}

/**
 * Converts FamilyMember[] into a valid UTF-8 GEDCOM 5.5.1 genealogy file.
 */
export function convertMembersToGEDCOM(members: FamilyMember[]): string {
  const lines: string[] = [];

  // ── GEDCOM 5.5.1 Header ────────────────────────────────────────────────────
  lines.push('0 HEAD');
  lines.push('1 SOUR ALBUHASSON_FAMILY_TREE');
  lines.push('2 VERS 2.0');
  lines.push('2 NAME شجرة عائلة البوحسون');
  lines.push('2 CORP عائلة البوحسون · فخذ النواصر · آل جابر · قبيلة آل بوعينين');
  lines.push('1 DEST ANY');
  lines.push(`1 DATE ${formatGedcomToday()}`);
  lines.push('1 SUBM @SUBM1@');
  lines.push('1 FILE albuhasson_family_tree.ged');
  lines.push('1 CHAR UTF-8');
  lines.push('1 LANG Arabic');
  lines.push('1 GEDC');
  lines.push('2 VERS 5.5.1');
  lines.push('2 FORM LINEAGE-LINKED');
  lines.push('1 NOTE شجرة عائلة البوحسون - فخذ النواصر - آل جابر - قبيلة آل بوعينين - https://s3dmhb.github.io/BH/');

  // Submitter record
  lines.push('0 @SUBM1@ SUBM');
  lines.push('1 NAME أرشيف عائلة البوحسون');
  lines.push('1 WWW https://s3dmhb.github.io/BH/');

  // ── Assign stable @I#@ IDs ─────────────────────────────────────────────────
  const indiIdMap = new Map<string, string>();
  members.forEach((member, idx) => {
    indiIdMap.set(member.id, `@I${idx + 1}@`);
  });

  // ── Build family units (@F#@) grouped by father_id ─────────────────────────
  interface FamRecord {
    famId: string;
    parentId: string;
    parentGender: 'male' | 'female';
    spouseInfo?: string;
    childrenIds: string[];
  }

  const childrenByParent = new Map<string, FamilyMember[]>();
  members.forEach((member) => {
    if (member.father_id && indiIdMap.has(member.father_id)) {
      const existing = childrenByParent.get(member.father_id) || [];
      existing.push(member);
      childrenByParent.set(member.father_id, existing);
    }
  });

  const famRecords: FamRecord[] = [];
  const famsByParentId = new Map<string, string>();
  const famcByChildId = new Map<string, string>();

  let famCounter = 1;
  members.forEach((member) => {
    const kids = childrenByParent.get(member.id);
    if (kids && kids.length > 0) {
      const famId = `@F${famCounter++}@`;
      // Sort children by birth year when available
      const sortedKids = [...kids].sort((a, b) => {
        const ya = parseInt((a.birth_date || '').replace(/\D/g, ''), 10) || 9999;
        const yb = parseInt((b.birth_date || '').replace(/\D/g, ''), 10) || 9999;
        return ya - yb;
      });
      const childIds = sortedKids.map((c) => c.id);

      famRecords.push({
        famId,
        parentId: member.id,
        parentGender: member.gender,
        spouseInfo: member.spouse_info,
        childrenIds: childIds,
      });

      famsByParentId.set(member.id, famId);
      childIds.forEach((cid) => famcByChildId.set(cid, famId));
    }
  });

  // ── Emit INDI records ──────────────────────────────────────────────────────
  members.forEach((member) => {
    const indiId = indiIdMap.get(member.id)!;
    lines.push(`0 ${indiId} INDI`);
    lines.push(`1 NAME ${formatGedcomName(member.full_name)}`);
    lines.push(`2 GIVN ${sanitizeLine(member.full_name)}`);
    lines.push('2 SURN البوحسون');

    if (member.nickname && member.nickname.trim()) {
      lines.push(`1 NICK ${sanitizeLine(member.nickname)}`);
    }

    lines.push(`1 SEX ${member.gender === 'female' ? 'F' : 'M'}`);

    if (member.birth_date && member.birth_date.trim()) {
      lines.push('1 BIRT');
      lines.push(`2 DATE ${sanitizeLine(member.birth_date)}`);
    }

    if (!member.is_living) {
      if (member.death_date && member.death_date.trim()) {
        lines.push('1 DEAT');
        lines.push(`2 DATE ${sanitizeLine(member.death_date)}`);
      } else {
        lines.push('1 DEAT Y');
      }
    }

    const famc = famcByChildId.get(member.id);
    if (famc) {
      lines.push(`1 FAMC ${famc}`);
    }

    const fams = famsByParentId.get(member.id);
    if (fams) {
      lines.push(`1 FAMS ${fams}`);
    }

    // Structured metadata notes
    const noteParts: string[] = [];
    if (member.generation) noteParts.push(`الجيل: ${member.generation}`);
    if (member.branch) noteParts.push(`الفرع: ${member.branch}`);
    if (member.sub_family) noteParts.push(`الأسرة الفرعية: ${member.sub_family}`);
    if (member.spouse_info) {
      noteParts.push(`${member.gender === 'male' ? 'الزوجات' : 'الزوج'}: ${member.spouse_info}`);
    }
    if (member.gender === 'male' && member.bio) {
      noteParts.push(`السيرة: ${member.bio}`);
    }
    if (member.gender === 'female' && member.children_summary) {
      noteParts.push(`الأبناء: ${member.children_summary}`);
    }
    if (member.gender === 'female' && member.notes) {
      noteParts.push(`ملاحظات: ${member.notes}`);
    }

    if (noteParts.length > 0) {
      lines.push(...buildGedcomNoteLines(noteParts.join('\n')));
    }
  });

  // ── Emit FAM records ───────────────────────────────────────────────────────
  famRecords.forEach((fam) => {
    lines.push(`0 ${fam.famId} FAM`);
    const parentIndiId = indiIdMap.get(fam.parentId)!;
    if (fam.parentGender === 'female') {
      lines.push(`1 WIFE ${parentIndiId}`);
    } else {
      lines.push(`1 HUSB ${parentIndiId}`);
    }
    fam.childrenIds.forEach((cid) => {
      const childIndi = indiIdMap.get(cid);
      if (childIndi) {
        lines.push(`1 CHIL ${childIndi}`);
      }
    });
    if (fam.spouseInfo && fam.spouseInfo.trim()) {
      lines.push(...buildGedcomNoteLines(`معلومات الزوجية: ${fam.spouseInfo}`));
    }
  });

  // ── Trailer ────────────────────────────────────────────────────────────────
  lines.push('0 TRLR');

  return lines.join('\r\n') + '\r\n';
}

/**
 * Triggers a browser download of the GEDCOM 5.5.1 UTF-8 file (.ged).
 */
export function downloadGEDCOM(
  members: FamilyMember[],
  filename = `albuhasson_family_tree_${new Date().toISOString().slice(0, 10)}.ged`
): void {
  const gedcomContent = convertMembersToGEDCOM(members);
  const blob = new Blob([gedcomContent], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
