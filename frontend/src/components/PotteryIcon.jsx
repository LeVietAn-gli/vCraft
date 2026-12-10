/** Local SVG illustrations share the site's pottery palette through currentColor and CSS tokens. */
export function PotteryIcon({ variant, className }) {
  const illustrations = {
    workshop: (
      <>
        <path d="M18 54 64 25l46 29M27 50v55h74V50M53 105V76h23v29M35 62h10v13H35M85 62h10v13H85" />
        <path d="M48 39v-14h11v7M17 110h94M82 85h9l-2 6q12 19-3 19t-3-19z" />
      </>
    ),
    products: (
      <>
        <path d="M33 26h26l-5 18q-2 8 3 17c20 35 11 49-11 49S15 96 35 61q5-9 3-17z" />
        <path d="M27 83q19 13 38 0M30 92q17 10 32 0M37 26v-7h18v7M78 65h25v23q0 14-13 14T78 88zM103 70h6q15 10-6 19M72 107h37" />
      </>
    ),
    batches: (
      <>
        <path d="M14 53 49 36l35 17-35 18zM14 53v43l35 18 35-18V53M49 71v43M30 45l35 18" />
        <path d="M83 14h13v13H83zM105 14h13v13h-13zM83 36h13v13H83zM105 36h6v6h7v10M105 52h6M111 30h7" />
        <path d="M25 84h13M25 92h9" />
      </>
    ),
    journal: (
      <>
        <path d="M18 55h23l8-11h28l8 11h25v49H18zM26 64h12" />
        <circle cx="65" cy="79" r="17" />
        <circle cx="65" cy="79" r="9" />
        <path d="M21 33q40-15 85 0M31 22h65M47 113h38M65 109v9" />
      </>
    ),
    invitations: (
      <>
        <path d="M15 41h98v63H15zM15 43l49 36 49-36M16 103l33-32M112 103 80 72" />
        <path d="M50 30h28l-4 10q-3 6 2 12H52q5-6 2-12zM49 30v-8h30v8" />
        <path d="M25 26h8M29 22v8M99 22h8M103 18v8" />
      </>
    ),
    preferences: (
      <>
        <path d="m64 17 7 10 13-2 2 13 11 7-7 11 3 13-13 2-7 12-11-7-13 3-2-13-11-7 7-11-3-13 13-2z" />
        <circle cx="64" cy="49" r="13" />
        <path d="M35 91h48v12q0 16-24 16t-24-16zM83 94h9q18 8-9 17M28 120h65" />
      </>
    ),
    tasks: (
      <>
        <path d="M36 28H19v85h73V28H76M41 19h30v17H41zM32 54l5 5 9-11M51 54h25M32 76l5 5 9-11M51 76h25M32 97h16" />
        <path d="M85 73h16l-3 10q15 19 3 25H85q-12-6 3-25zM79 112h29M94 112v10" />
      </>
    ),
    approval: (
      <>
        <path d="M15 57 53 29l38 28M24 52v57h59V52M43 109V78h21v31M32 63h9v11h-9" />
        <circle cx="94" cy="36" r="22" />
        <path d="m82 35 9 10 16-19M14 114h80" />
      </>
    ),
    allocation: (
      <>
        <path d="M64 17v30M32 70V55h64v15M64 47v8M25 63l7 7 7-7M89 63l7 7 7-7M16 83l16-8 16 8-16 8zM16 83v21l16 8 16-8V83M32 91v21M80 83l16-8 16 8-16 8zM80 83v21l16 8 16-8V83M96 91v21" />
        <path d="M54 17h20M57 8h14v9" />
      </>
    ),
    orders: (
      <>
        <path d="M18 18h62v94H18zM29 34h38M29 49h38M29 64h27M29 79h19M29 94h17" />
        <path d="M80 58h24v13q16 11 13 31t-25 15q-22 0-25-15T80 71zM75 91q18 9 36 0M80 58v-8h24v8" />
      </>
    ),
    community: (
      <>
        <path d="M17 48h28l48-26v70L45 67H17zM27 67l10 37h16L43 67M93 45q25 13 0 26M105 29l9-7M109 89l8 8" />
        <path d="M19 118q9-9 18 0t18 0 18 0 18 0 18 0" />
      </>
    ),
  }
  return (
    <svg
      className={className}
      viewBox="0 0 128 128"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {illustrations[variant] ?? illustrations.products}
    </svg>
  )
}

export function CeramicPattern({ className, watermark = false }) {
  return (
    <svg
      className={className}
      viewBox={watermark ? '0 0 240 240' : '0 0 240 24'}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      aria-hidden="true"
      focusable="false"
    >
      {watermark ? (
        <>
          <circle cx="120" cy="120" r="104" />
          <circle cx="120" cy="120" r="94" />
          <path d="M89 49h62l-12 39q-5 15 9 35c45 65 19 80-28 80s-73-15-28-80q14-20 9-35z" />
          <path d="M83 151q37 25 74 0M78 163q42 27 84 0M47 65q12-12 24 0M170 65q12-12 24 0M51 189q12-12 24 0M165 189q12-12 24 0" />
        </>
      ) : (
        <>
          <path d="M0 7q10-9 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0M0 17q10-9 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0" />
        </>
      )}
    </svg>
  )
}
