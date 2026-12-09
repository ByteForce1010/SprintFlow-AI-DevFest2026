import React from 'react'

/**
 * Custom animated SVG launch illustration for the login hero panel.
 */
export default function LoginRocketArt() {
  return (
    <svg
      viewBox="0 0 400 360"
      className="w-full h-auto block select-none"
      role="img"
      aria-label="SprintFlow AI Rocket Launch"
    >
      <defs>
        {/* Night sky background */}
        <linearGradient id="lr-sky" x1="0" y1="0" x2="0.4" y2="1">
          <stop offset="0%" stopColor="#080A1F" />
          <stop offset="58%" stopColor="#13153D" />
          <stop offset="100%" stopColor="#1C1950" />
        </linearGradient>

        {/* Ambient violet halo around the rocket */}
        <radialGradient id="lr-rocket-halo" cx="62%" cy="36%" r="48%">
          <stop offset="0%" stopColor="#818CF8" stopOpacity="0.32" />
          <stop offset="55%" stopColor="#6366F1" stopOpacity="0.1" />
          <stop offset="100%" stopColor="#13153D" stopOpacity="0" />
        </radialGradient>

        {/* Warm peach-gold glow cast onto clouds by the exhaust */}
        <radialGradient id="lr-cloud-warmth" cx="46%" cy="56%" r="36%">
          <stop offset="0%" stopColor="#FDBA74" stopOpacity="0.45" />
          <stop offset="45%" stopColor="#C084FC" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#1C1950" stopOpacity="0" />
        </radialGradient>

        {/* Rocket fuselage 3D shading */}
        <linearGradient id="lr-body-grad" x1="0.1" y1="0.15" x2="0.95" y2="0.85">
          <stop offset="0%" stopColor="#F5F3FF" />
          <stop offset="42%" stopColor="#C4B5FD" />
          <stop offset="100%" stopColor="#7C67E5" />
        </linearGradient>

        {/* Pointed nose cone */}
        <linearGradient id="lr-nose-grad" x1="0.15" y1="0" x2="0.9" y2="1">
          <stop offset="0%" stopColor="#7C6DF2" />
          <stop offset="48%" stopColor="#5B4BE0" />
          <stop offset="100%" stopColor="#3730A3" />
        </linearGradient>

        {/* Swept fins */}
        <linearGradient id="lr-fin-left" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#4338CA" />
          <stop offset="100%" stopColor="#1E1B4B" />
        </linearGradient>
        <linearGradient id="lr-fin-right" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#3730A3" />
          <stop offset="100%" stopColor="#17143B" />
        </linearGradient>

        {/* Porthole glass */}
        <radialGradient id="lr-porthole-glass" cx="38%" cy="35%" r="65%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#BAE6FD" />
          <stop offset="100%" stopColor="#38BDF8" />
        </radialGradient>

        {/* Exhaust flame plume */}
        <linearGradient id="lr-flame-outer" x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="#FFFBEB" />
          <stop offset="22%" stopColor="#FDE047" />
          <stop offset="58%" stopColor="#FB923C" stopOpacity="0.92" />
          <stop offset="88%" stopColor="#A855F7" stopOpacity="0.4" />
          <stop offset="100%" stopColor="#7C3AED" stopOpacity="0" />
        </linearGradient>

        <linearGradient id="lr-flame-core" x1="0.5" y1="0" x2="0.5" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="45%" stopColor="#FEF08A" />
          <stop offset="100%" stopColor="#FDBA74" stopOpacity="0" />
        </linearGradient>

        {/* Cloud layer gradients */}
        <linearGradient id="lr-cloud-back" x1="0" y1="0" x2="0.3" y2="1">
          <stop offset="0%" stopColor="#312978" />
          <stop offset="100%" stopColor="#1D184D" />
        </linearGradient>

        <linearGradient id="lr-cloud-mid" x1="0.3" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#C4B5FD" />
          <stop offset="32%" stopColor="#8B74EB" />
          <stop offset="72%" stopColor="#5440B8" />
          <stop offset="100%" stopColor="#2A2066" />
        </linearGradient>

        <linearGradient id="lr-cloud-warm-crest" x1="0.55" y1="0" x2="0.35" y2="1">
          <stop offset="0%" stopColor="#FDE68A" stopOpacity="0.85" />
          <stop offset="28%" stopColor="#DDD6FE" />
          <stop offset="68%" stopColor="#7C65DB" />
          <stop offset="100%" stopColor="#35267A" />
        </linearGradient>

        <linearGradient id="lr-cloud-front" x1="0.2" y1="0" x2="0.6" y2="1">
          <stop offset="0%" stopColor="#5B44B8" />
          <stop offset="50%" stopColor="#3C2A85" />
          <stop offset="100%" stopColor="#1F164D" />
        </linearGradient>

        {/* Clip path for clean ogive rocket fuselage & nose cone */}
        <clipPath id="lr-body-clip">
          <path d="M 0 -72 C 30 -34, 34 16, 18 46 L -18 46 C -34 16, -30 -34, 0 -72 Z" />
        </clipPath>

        {/* Soft glow filters */}
        <filter id="lr-glow-cyan" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="4.5" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>

        <filter id="lr-glow-flame" x="-35%" y="-20%" width="170%" height="150%">
          <feGaussianBlur stdDeviation="7" />
        </filter>

        <filter id="lr-glow-star" x="-60%" y="-60%" width="220%" height="220%">
          <feGaussianBlur stdDeviation="1.8" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>

      {/* Sky base */}
      <rect width="400" height="360" fill="url(#lr-sky)" />
      <rect width="400" height="360" fill="url(#lr-rocket-halo)" />
      <rect width="400" height="360" fill="url(#lr-cloud-warmth)" />

      {/* Distant starfield */}
      <g fill="#C7D2FE">
        <circle cx="48" cy="56" r="1.5" opacity="0.55" />
        <circle cx="96" cy="36" r="1.1" opacity="0.45" />
        <circle cx="176" cy="48" r="1.6" opacity="0.6" />
        <circle cx="240" cy="28" r="1.2" opacity="0.5" />
        <circle cx="352" cy="50" r="1.7" opacity="0.65" />
        <circle cx="372" cy="118" r="1.2" opacity="0.5" />
        <circle cx="66" cy="142" r="1.3" opacity="0.5" />
        <circle cx="310" cy="196" r="1.5" opacity="0.55" />
      </g>

      {/* Four-point twinkling stars */}
      <g filter="url(#lr-glow-star)">
        <path
          d="M142 74 Q142 84 152 84 Q142 84 142 94 Q142 84 132 84 Q142 84 142 74 Z"
          fill="#A5B4FC"
          className="sf-star-twinkle"
        />
        <path
          d="M340 156 Q340 165 349 165 Q340 165 340 174 Q340 165 331 165 Q340 165 340 156 Z"
          fill="#C4B5FD"
          className="sf-star-twinkle"
          style={{ animationDelay: '1.1s' }}
        />
        <path
          d="M74 96 Q74 102 80 102 Q74 102 74 108 Q74 102 68 102 Q74 102 74 96 Z"
          fill="#93C5FD"
          className="sf-star-twinkle"
          style={{ animationDelay: '2.1s' }}
        />
        <path
          d="M278 62 Q278 67 283 67 Q278 67 278 72 Q278 67 273 67 Q278 67 278 62 Z"
          fill="#E0E7FF"
          className="sf-star-twinkle"
          style={{ animationDelay: '0.6s' }}
        />
      </g>

      {/* Deep indigo background clouds */}
      <path
        d="M -10 198 C 22 170, 72 178, 92 212 C 118 194, 152 204, 168 230 C 194 214, 232 222, 248 242 C 276 218, 326 220, 348 240 C 370 218, 392 220, 410 234 L 410 370 L -10 370 Z"
        fill="url(#lr-cloud-back)"
        opacity="0.92"
      />

      {/* Floating rocket & exhaust jet */}
      <g className="sf-rocket-float">
        <g transform="translate(248, 122) rotate(40)">
          {/* Subtle atmospheric speed streaks */}
          <path
            d="M -40 18 Q -42 58 -36 96"
            stroke="#6366F1"
            strokeWidth="2.5"
            strokeLinecap="round"
            fill="none"
            opacity="0.28"
          />
          <path
            d="M 40 18 Q 42 58 36 96"
            stroke="#818CF8"
            strokeWidth="2"
            strokeLinecap="round"
            fill="none"
            opacity="0.24"
          />

          {/* Exhaust flame plume */}
          <g className="sf-flame-pulse">
            <path
              d="M -17 50 Q -36 105 -46 158 L 46 158 Q 36 105 17 50 Z"
              fill="#FDBA74"
              opacity="0.34"
              filter="url(#lr-glow-flame)"
            />
            <path
              d="M -14 48 C -22 88, -32 126, -34 166 L 34 166 C 32 126, 22 88, 14 48 Z"
              fill="url(#lr-flame-outer)"
            />
            <path
              d="M -8 48 C -12 80, -15 112, 0 144 C 15 112, 12 80, 8 48 Z"
              fill="url(#lr-flame-core)"
            />
          </g>

          {/* Left & right swept fins */}
          <path
            d="M -22 14 C -40 24, -44 46, -38 64 L -17 44 Z"
            fill="url(#lr-fin-left)"
          />
          <path
            d="M -38 64 L -34 55 L -30 58 Z"
            fill="#E879F9"
            opacity="0.85"
          />
          <path
            d="M 22 14 C 40 24, 44 46, 38 64 L 17 44 Z"
            fill="url(#lr-fin-right)"
          />
          <path
            d="M 38 64 L 34 55 L 30 58 Z"
            fill="#C084FC"
            opacity="0.7"
          />

          {/* Thruster nozzle collar */}
          <path d="M -15 44 L 15 44 L 12 52 L -12 52 Z" fill="#1E1B4B" />
          <path d="M -12 46 L 12 46" stroke="#6366F1" strokeWidth="1.2" opacity="0.5" />

          {/* Main rocket fuselage + nose cone (clipped for seamless curves) */}
          <g clipPath="url(#lr-body-clip)">
            <rect x="-40" y="-80" width="80" height="140" fill="url(#lr-body-grad)" />
            {/* Left specular highlight rim */}
            <path
              d="M -26 -36 C -22 0, -18 28, -12 48 L -22 48 C -30 22, -32 -12, -26 -36 Z"
              fill="#FFFFFF"
              opacity="0.32"
            />
            {/* Nose cone section */}
            <path
              d="M -32 -32 Q 0 -24 32 -32 L 32 -80 L -32 -80 Z"
              fill="url(#lr-nose-grad)"
            />
            {/* Subtle highlight along nose edge */}
            <path
              d="M 0 -72 C -14 -54, -20 -42, -23 -32"
              stroke="#A5B4FC"
              strokeWidth="2"
              strokeLinecap="round"
              fill="none"
              opacity="0.45"
            />
          </g>

          {/* Fuselage rim outline */}
          <path
            d="M 0 -72 C 30 -34, 34 16, 18 46 L -18 46 C -34 16, -30 -34, 0 -72 Z"
            fill="none"
            stroke="#DDD6FE"
            strokeWidth="1.1"
            opacity="0.45"
          />

          {/* Center tail fin */}
          <path d="M 0 18 C -4 34, -4 50, 0 58 C 4 50, 4 34, 0 18 Z" fill="#231D5E" />

          {/* Glowing cyan porthole */}
          <circle cx="0" cy="-6" r="15" fill="#272066" stroke="#818CF8" strokeWidth="1.2" opacity="0.95" />
          <circle
            cx="0"
            cy="-6"
            r="10.5"
            fill="url(#lr-porthole-glass)"
            filter="url(#lr-glow-cyan)"
          />
          <circle cx="-3.5" cy="-9.5" r="2.6" fill="#FFFFFF" opacity="0.9" />
        </g>
      </g>

      {/* Midground volumetric clouds catching warm exhaust light */}
      <path
        d="M -10 218 C 18 192, 68 194, 90 226 C 118 206, 160 216, 174 248 C 194 238, 224 244, 240 264 C 272 246, 316 254, 336 276 C 362 252, 392 256, 410 274 L 410 370 L -10 370 Z"
        fill="url(#lr-cloud-warm-crest)"
      />
      <path
        d="M -10 240 C 32 224, 72 238, 94 268 C 122 252, 162 262, 182 288 C 216 272, 254 282, 276 306 C 310 282, 360 282, 410 304 L 410 370 L -10 370 Z"
        fill="url(#lr-cloud-mid)"
        opacity="0.94"
      />

      {/* Foreground deep indigo-purple billowing clouds */}
      <path
        d="M -10 278 C 28 264, 70 276, 98 304 C 132 284, 174 294, 198 320 C 232 302, 272 312, 298 332 C 334 308, 376 312, 410 330 L 410 370 L -10 370 Z"
        fill="url(#lr-cloud-front)"
      />
      <path
        d="M -10 316 C 46 302, 102 318, 138 340 C 182 324, 232 332, 268 352 C 318 334, 368 338, 410 354 L 410 370 L -10 370 Z"
        fill="#16103D"
      />
    </svg>
  )
}
