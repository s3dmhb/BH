import React, { useMemo } from 'react';
import { FamilyMember } from '../types/family';

export interface ComputedTreeLink {
  source: FamilyMember;
  target: FamilyMember;
  sourceX: number;
  sourceY: number;
  targetX: number;
  targetY: number;
}

interface TreeLinksLayerProps {
  links: ComputedTreeLink[];
  layoutMode: 'horizontal' | 'vertical';
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
  distinctGenerations: number[];
  levelHeight: number;
  levelWidth: number;
  activeId: string | null;
  ancestorIds: Set<string>;
  descendantIds: Set<string>;
}

/**
 * Memoized SVG connection & generation-guide layer.
 * Pre-computes cubic Bézier paths strictly when layout/links change so pan/zoom/hover never recomputes path geometry.
 */
export const TreeLinksLayer = React.memo<TreeLinksLayerProps>(
  ({
    links,
    layoutMode,
    bounds,
    distinctGenerations,
    levelHeight,
    levelWidth,
    activeId,
    ancestorIds,
    descendantIds,
  }) => {
    const precomputedLinks = useMemo(() => {
      return links.map((link) => {
        const { sourceX, sourceY, targetX, targetY } = link;
        let pathData: string;
        if (layoutMode === 'horizontal') {
          const midX = (sourceX + targetX) / 2;
          pathData = `M ${sourceX} ${sourceY} C ${midX} ${sourceY}, ${midX} ${targetY}, ${targetX} ${targetY}`;
        } else {
          const midY = (sourceY + targetY) / 2;
          pathData = `M ${sourceX} ${sourceY} C ${sourceX} ${midY}, ${targetX} ${midY}, ${targetX} ${targetY}`;
        }
        return {
          key: `${link.source.id}-${link.target.id}`,
          sourceId: link.source.id,
          targetId: link.target.id,
          sourceX,
          sourceY,
          targetX,
          targetY,
          pathData,
        };
      });
    }, [links, layoutMode]);

    const hasActiveFocus = Boolean(activeId);

    return (
      <svg
        className="absolute overflow-visible pointer-events-none"
        style={{
          left: 0,
          top: 0,
          width: '100%',
          height: '100%',
        }}
      >
        <defs>
          <filter id="goldGlow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="1" stdDeviation="2.5" floodColor="#d97706" floodOpacity="0.5" />
          </filter>
        </defs>

        {/* Generational Guide Ribbons */}
        {layoutMode === 'vertical' &&
          distinctGenerations.map((gen) => {
            const tierY = (gen - 1) * levelHeight;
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

        {layoutMode === 'horizontal' &&
          distinctGenerations.map((gen) => {
            const tierX = -((gen - 1) * levelWidth);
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

        {/* D3-Hierarchy Lineage Cables */}
        {precomputedLinks.map((link) => {
          const isAncestorLink =
            ancestorIds.has(link.targetId) ||
            (link.targetId === activeId && ancestorIds.has(link.sourceId));
          const isDescendantLink =
            descendantIds.has(link.targetId) ||
            (link.sourceId === activeId && descendantIds.has(link.targetId));
          const isActiveLink = isAncestorLink || isDescendantLink;

          return (
            <g key={link.key}>
              {isAncestorLink && (
                <path
                  d={link.pathData}
                  fill="none"
                  stroke="#f59e0b"
                  strokeWidth={7.5}
                  strokeOpacity={0.25}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              )}

              <path
                d={link.pathData}
                fill="none"
                stroke={isAncestorLink ? '#d97706' : isDescendantLink ? '#0d9488' : '#64748b'}
                strokeWidth={isAncestorLink ? 3.8 : isDescendantLink ? 3.2 : 2.1}
                strokeOpacity={isActiveLink ? 1 : hasActiveFocus ? 0.32 : 0.72}
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={isAncestorLink ? 'url(#goldGlow)' : undefined}
              />

              {isActiveLink && (
                <path
                  d={link.pathData}
                  fill="none"
                  stroke={isAncestorLink ? '#fbbf24' : '#2dd4bf'}
                  strokeWidth={2}
                  strokeDasharray="6 8"
                />
              )}

              <circle
                cx={link.sourceX}
                cy={link.sourceY}
                r={isActiveLink ? 4.5 : 3.5}
                fill={isActiveLink ? '#d97706' : '#0284c7'}
                stroke="#ffffff"
                strokeWidth={1.5}
              />

              <circle
                cx={link.targetX}
                cy={link.targetY}
                r={isActiveLink ? 4.5 : 3.5}
                fill={isActiveLink ? '#d97706' : '#64748b'}
                stroke="#ffffff"
                strokeWidth={1.5}
              />
            </g>
          );
        })}
      </svg>
    );
  }
);

TreeLinksLayer.displayName = 'TreeLinksLayer';
