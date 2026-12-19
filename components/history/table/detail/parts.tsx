'use client';

import { Chip, CopyControl, LongValue, shareLabel } from '../DetailParts';
import LookUp from '../LookUp';
import type { DetailFact } from './model';

export function FactBody({ fact }: { fact: DetailFact }) {
  if (fact.node) return <>{fact.node}</>;
  if (fact.chips) {
    return (
      <span className="flex flex-wrap gap-1.5">
        {fact.chips.map((chip) => {
          const risk = fact.chipRisks?.[chip];
          return (
            <span key={chip} title={risk?.text}>
              <Chip
                tone={
                  risk?.level === 'high'
                    ? 'gap-1.5 border-red-300/60 bg-red-300/10 text-red-100'
                    : risk
                      ? 'gap-1.5 border-orange-300/50 bg-orange-300/[0.08] text-orange-100'
                      : 'border-white/15 text-gray-200'
                }
              >
                {risk && (
                  <span
                    aria-hidden="true"
                    className={`size-1.5 shrink-0 rounded-full ${risk.level === 'high' ? 'bg-red-300' : 'bg-orange-300'}`}
                  />
                )}
                <span className={fact.mono ? 'break-all font-mono' : ''}>{chip}</span>
                {risk && (
                  <span className="sr-only">
                    {risk.level === 'high' ? ', high risk: ' : ', review: '}
                    {risk.text}
                  </span>
                )}
              </Chip>
            </span>
          );
        })}
      </span>
    );
  }
  return <LongValue value={fact.value} mono={Boolean(fact.mono)} />;
}

export function FactTools({ fact }: { fact: DetailFact }) {
  return (
    <>
      {fact.lookup && <LookUp links={fact.lookup} value={fact.value} />}
      {fact.copyLabel && (
        <CopyControl
          value={fact.value}
          label={fact.label}
          copyLabel={fact.copyLabel}
        />
      )}
    </>
  );
}

export function factCount(fact: DetailFact) {
  return shareLabel(fact.count);
}
