/** Decorative local SVGs, using the surrounding card's CSS variable colors. */
export function MilestoneArtwork({ kind = 'other', className }) {
  const designs = {
    forming: (
      <>
        <path d="M21 86q43-20 86 0-43 20-86 0zM64 96v25M42 121h44" />
        <path d="M42 77q-7-19 4-34l4-11h28l4 11q11 15 4 34M43 60q21 9 42 0M44 68q20 8 40 0M48 48q16 6 32 0" />
        <path d="m28 42 8 5M96 42l-8 5M59 20h10" />
      </>
    ),
    painting: (
      <>
        <path d="M29 98q18-9 35 0 17-9 35 0M64 98V70M64 83q-20-28 0-50 20 22 0 50zM59 86q-27-7-29-27 24-1 29 27zM69 86q27-7 29-27-24-1-29 27zM30 110q34 9 68 0" />
        <path d="m83 39 25-26 9 8-25 26zM83 39q-11 1-12 17 16-2 21-9" />
      </>
    ),
    inspection: (
      <>
        <path d="M31 26h36l-6 20q-2 9 7 22c21 35 12 48-19 48S9 103 30 68q9-13 7-22zM28 90q22 10 43 0M31 26v-8h36v8" />
        <circle cx="92" cy="57" r="24" />
        <path d="m80 56 9 9 16-18M108 76l12 15" />
      </>
    ),
    other: (
      <>
        <path d="M18 52h24l8-12h28l8 12h24v54H18zM25 62h12" />
        <circle cx="64" cy="78" r="18" />
        <circle cx="64" cy="78" r="10" />
        <path d="M18 25q9-8 18 0t18 0 18 0 18 0 18 0M18 117q9-8 18 0t18 0 18 0 18 0 18 0" />
      </>
    ),
    empty: (
      <>
        <path d="M45 24h38l-6 22q-2 9 8 24c23 35 10 47-21 47S20 105 43 70q10-15 8-24zM45 24v-9h38v9M39 88q25 13 50 0M41 98q23 11 46 0" />
        <path d="M19 34h10M24 29v10M99 23h10M104 18v10" />
      </>
    ),
  }
  return (
    <svg
      viewBox="0 0 128 128"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {designs[kind] ?? designs.other}
    </svg>
  )
}
