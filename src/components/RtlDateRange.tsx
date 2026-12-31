import React from 'react';
import { DateEndpointDisplay } from '../utils/lifespanFormat';

interface RtlDateEndpointProps {
  endpoint: DateEndpointDisplay;
  className?: string;
}

/**
 * Renders a single date (e.g. "1902 م" or "1345 هـ") in strict Arabic RTL reading order:
 * digits stay internally LTR (so "1902-05-14" never flips), while the calendar marker
 * sits immediately to the left of the year in RTL flow.
 */
export const RtlDateEndpoint: React.FC<RtlDateEndpointProps> = ({ endpoint, className = '' }) => {
  if (endpoint.isDescriptive) {
    return (
      <span dir="rtl" className={`inline-flex items-center tabular-nums ${className}`}>
        {endpoint.core}
      </span>
    );
  }

  return (
    <span dir="rtl" className={`inline-flex items-center gap-0.5 tabular-nums whitespace-nowrap ${className}`}>
      <span dir="ltr">{endpoint.core}</span>
      {endpoint.suffix && <span>{endpoint.suffix}</span>}
    </span>
  );
};

interface RtlDateRangeProps {
  birth: DateEndpointDisplay;
  death: DateEndpointDisplay;
  className?: string;
  separatorClassName?: string;
}

/**
 * Renders a strict RTL birth-to-death date range where BIRTH is ALWAYS on the RIGHT
 * and DEATH is ALWAYS on the LEFT (e.g. "1902 م – 2005 م" reading right-to-left).
 * Uses RTL flexbox child ordering so Safari, Chrome, iOS, and Android can never flip it.
 */
export const RtlDateRange: React.FC<RtlDateRangeProps> = ({
  birth,
  death,
  className = '',
  separatorClassName = 'opacity-75'
}) => {
  return (
    <span
      dir="rtl"
      className={`inline-flex items-center gap-1 tabular-nums whitespace-nowrap ${className}`}
    >
      <RtlDateEndpoint endpoint={birth} />
      <span aria-hidden="true" className={separatorClassName}>
        –
      </span>
      <RtlDateEndpoint endpoint={death} />
    </span>
  );
};
