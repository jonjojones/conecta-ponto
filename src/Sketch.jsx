import React, { useId } from 'react';

// A hand-drawn view of Ponto Chique: the chapadas on the horizon, the little houses, Praça
// Santana with its coreto, trees, benches and lamp posts, the Matriz de Senhora Sant'Ana, and the
// Rio São Francisco with a fishing canoe and a sandbank. Clean shapes go through a
// turbulence filter so the lines wobble like pencil on paper.
// The church is drawn from a typical northern Minas parish church, not from a survey of the
// real building: adjust the "church" group to match it.
export default function Sketch({ className = '' }) {
  const id = useId().replace(/:/g, '');
  const pencil = `pencil-${id}`;
  const wash = `wash-${id}`;
  const sky = `sky-${id}`;
  const water = `water-${id}`;
  return <svg className={`sketch ${className}`} viewBox="0 0 1200 380" preserveAspectRatio="xMidYMax slice" role="img"
    aria-label="Desenho de Ponto Chique: a Praça Santana com o coreto, a Igreja Matriz de Senhora Sant’Ana e o Rio São Francisco">
    <defs>
      <filter id={pencil} x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="7" />
        <feDisplacementMap in="SourceGraphic" scale="3.2" />
      </filter>
      <filter id={wash} x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="3" seed="3" />
        <feDisplacementMap in="SourceGraphic" scale="9" />
      </filter>
      <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fbf3e2" />
        <stop offset="1" stopColor="#f6e4c4" />
      </linearGradient>
      <linearGradient id={water} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#9cc7c6" />
        <stop offset="1" stopColor="#6b9ea6" />
      </linearGradient>
    </defs>

    <rect width="1200" height="380" fill={`url(#${sky})`} />

    {/* Watercolour washes, drawn loosely under the lines. */}
    <g filter={`url(#${wash})`} opacity=".9">
      <circle cx="955" cy="104" r="46" fill="#f3c776" opacity=".75" />
      <path d="M0 236 L80 228 C110 206 150 202 210 203 L330 202 C365 204 384 216 420 224 L520 228 L560 214 C595 200 650 198 705 200 L770 203 C810 207 830 216 870 224 L960 226 C990 210 1030 206 1080 207 L1200 210 L1200 300 L0 300 Z" fill="#dfe0c1" />
      <rect x="0" y="282" width="1200" height="44" fill="#ead9b8" />
      <path d="M0 324 C150 315 300 330 450 321 S750 314 900 323 S1100 330 1200 318 L1200 380 L0 380 Z" fill={`url(#${water})`} />
      <path d="M860 352 C900 338 990 336 1050 348 C1010 358 920 360 860 352 Z" fill="#f1e2bc" />
      {/* Tree canopies */}
      <circle cx="455" cy="222" r="44" fill="#9bb37a" opacity=".85" />
      <circle cx="420" cy="238" r="28" fill="#a7bd84" opacity=".85" />
      <circle cx="975" cy="226" r="40" fill="#9bb37a" opacity=".85" />
      <circle cx="1010" cy="244" r="26" fill="#a7bd84" opacity=".85" />
      <circle cx="120" cy="250" r="22" fill="#b4c08c" opacity=".8" />
      <circle cx="232" cy="246" r="18" fill="#b4c08c" opacity=".8" />
      {/* House walls and roofs */}
      <rect x="290" y="244" width="58" height="40" fill="#f6eedc" />
      <rect x="350" y="250" width="50" height="34" fill="#f2d48f" />
      {/* Coreto: white posts and a terracotta roof */}
      <path d="M486 248 C505 242 565 242 584 248 L552 222 Q535 200 518 222 Z" fill="#cd8a69" />
      <rect x="490" y="276" width="90" height="11" fill="#f3e9d4" />
      <path d="M284 246 L319 224 L354 246 Z M346 252 L375 232 L404 252 Z" fill="#cf8f6c" />
      {/* Church */}
      <rect x="762" y="198" width="150" height="88" fill="#f8f2e4" />
      <path d="M752 202 L780 176 L918 176 L930 202 Z" fill="#cd8a69" />
      <rect x="685" y="88" width="40" height="72" fill="#fdfaf2" />
      <path d="M679 92 L705 62 L731 92 Z" fill="#cd8a69" />
      <path d="M640 172 L705 128 L770 172 L770 286 L640 286 Z" fill="#fdfaf2" />
      <rect x="640" y="172" width="10" height="114" fill="#ecc98b" />
      <rect x="760" y="172" width="10" height="114" fill="#ecc98b" />
      <path d="M690 286 L690 242 Q705 224 720 242 L720 286 Z" fill="#8a6a4b" />
    </g>

    {/* Pencil lines */}
    <g filter={`url(#${pencil})`} fill="none" stroke="#4b4035" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {/* Sun rays and birds */}
      <circle cx="955" cy="104" r="40" opacity=".55" />
      <path d="M842 92 q7 -7 14 0 q7 -7 14 0 M884 70 q6 -6 12 0 q6 -6 12 0 M820 120 q5 -5 10 0 q5 -5 10 0" strokeWidth="1.4" />

      {/* Chapadas on the horizon */}
      <path d="M0 236 L80 228 C110 206 150 202 210 203 L330 202 C365 204 384 216 420 224 L520 228 L560 214 C595 200 650 198 705 200 M912 226 L960 226 C990 210 1030 206 1080 207 L1200 210" opacity=".6" />

      {/* Cerrado trees on the left */}
      <path d="M120 284 C118 270 124 262 118 250 M118 262 C110 256 104 258 100 252 M232 284 C230 268 236 260 232 246 M232 262 C240 256 246 258 250 252" />
      <path d="M100 250 C96 238 112 230 122 236 C130 228 146 236 140 248 C146 256 132 264 120 260 C108 264 98 258 100 250 Z" opacity=".7" />
      <path d="M216 244 C214 234 228 228 236 233 C246 230 254 240 248 248 C250 256 236 258 230 254 C220 258 212 252 216 244 Z" opacity=".7" />

      {/* Little houses */}
      <path d="M290 284 L290 246 L348 246 L348 284 M284 246 L319 224 L354 246 M304 284 L304 264 L318 264 L318 284 M328 256 L340 256 L340 268 L328 268 Z" />
      <path d="M350 284 L350 252 L400 252 L400 284 M346 252 L375 232 L404 252 M362 262 L374 262 L374 274 L362 274 Z M382 284 L382 266 L392 266 L392 284" />

      {/* Square: paving, benches, lamp posts, trees */}
      <path d="M0 286 L1200 286 M60 300 L1140 300 M0 314 L1200 314" opacity=".35" />
      <path d="M455 286 C452 270 458 258 452 240 M452 258 C442 250 432 252 426 244 M455 252 C466 246 474 248 480 240" />
      <path d="M416 236 C404 214 426 188 452 194 C468 172 506 186 500 212 C516 226 500 256 474 250 C460 266 430 262 420 248 C404 250 402 238 416 236 Z" />
      <path d="M975 286 C972 270 978 258 972 242 M972 260 C962 252 954 254 948 246 M975 256 C986 250 994 252 1000 244" />
      <path d="M942 236 C930 214 952 192 976 198 C992 178 1026 192 1020 216 C1036 230 1022 258 996 252 C982 268 954 262 946 250 C930 252 928 240 942 236 Z" />
      <path d="M1090 286 C1088 256 1094 226 1090 196 M1090 198 C1072 190 1060 196 1050 206 M1090 198 C1076 182 1064 182 1054 186 M1090 198 C1104 182 1118 182 1128 188 M1090 198 C1108 190 1122 196 1130 208 M1090 198 C1088 184 1094 176 1100 172" />
      <g>
        <path d="M486 248 C505 242 565 242 584 248 L552 222 Q535 200 518 222 Z M535 206 L535 197 M535 193 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0" strokeWidth="1.9" />
        <path d="M490 252 L580 252 M518 222 L552 222" opacity=".8" />
        <path d="M494 252 L494 276 M512 251 L512 276 M535 250 L535 276 M558 251 L558 276 M576 252 L576 276" strokeWidth="1.5" />
        <path d="M494 266 L576 266 M499 266 L499 276 M504 266 L504 276 M517 266 L517 276 M522 266 L522 276 M527 266 L527 276 M543 266 L543 276 M548 266 L548 276 M553 266 L553 276 M566 266 L566 276 M571 266 L571 276" strokeWidth="1.1" opacity=".85" />
        <path d="M490 276 L580 276 L580 287 L490 287 Z M528 287 L528 280 L542 280 L542 287" />
      </g>
      <path d="M612 293 l10 0 M628 293 l10 0 M644 296 l10 0 M766 293 l10 0 M782 296 l10 0 M798 293 l10 0 M600 307 l12 0 M640 307 l12 0 M700 307 l12 0 M760 307 l12 0 M820 307 l12 0" opacity=".4" />
      <path d="M880 286 L880 276 M920 286 L920 276 M872 276 L928 276 M872 270 L928 270" />
      <path d="M590 286 L590 240 M582 240 L598 240 L594 228 L586 228 Z M845 286 L845 240 M837 240 L853 240 L849 228 L841 228 Z" />

      {/* Matriz de Senhora Sant'Ana */}
      <g>
        <path d="M762 286 L762 198 L912 198 L912 286 M752 202 L780 176 L918 176 L930 202 Z" />
        <path d="M800 220 L800 246 Q808 236 816 246 L816 220 Q808 210 800 220 Z M850 220 L850 246 Q858 236 866 246 L866 220 Q858 210 850 220 Z" />
        <path d="M685 160 L685 88 L725 88 L725 160 M679 92 L705 62 L731 92 Z M705 62 L705 40 M697 48 L713 48" strokeWidth="2" />
        <path d="M697 124 L697 104 Q705 94 713 104 L713 124 Z" />
        <path d="M640 286 L640 172 L705 128 L770 172 L770 286 M636 174 L705 126 L774 174" strokeWidth="2" />
        <path d="M650 286 L650 172 M760 286 L760 172" opacity=".6" />
        <circle cx="705" cy="156" r="8" />
        <path d="M690 286 L690 242 Q705 224 720 242 L720 286 M705 236 L705 286" strokeWidth="2" />
        <path d="M662 200 L662 230 Q670 220 678 230 L678 200 Q670 190 662 200 Z M732 200 L732 230 Q740 220 748 230 L748 200 Q740 190 732 200 Z" />
        <path d="M658 286 L752 286 M664 292 L746 292" />
      </g>

      {/* People in the square */}
      <path d="M618 286 L622 272 L626 286 M622 272 L622 260 M616 266 L628 266 M622 254 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0" strokeWidth="1.5" />
      <path d="M798 286 L801 272 L805 286 M801 272 L801 261 M795 267 L807 267 M801 255 m-4 0 a4 4 0 1 0 8 0 a4 4 0 1 0 -8 0" strokeWidth="1.5" />
      <path d="M812 286 L814 277 L817 286 M814 277 L814 270 M810 273 L818 273 M814 266 m-3 0 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0" strokeWidth="1.3" />

      {/* Rio São Francisco: waves, sandbank, canoe with a fisherman */}
      <path d="M0 324 C150 315 300 330 450 321 S750 314 900 323 S1100 330 1200 318" strokeWidth="2" />
      <path d="M60 342 q20 -6 40 0 q20 6 40 0 M420 356 q18 -5 36 0 q18 5 36 0 M640 340 q20 -6 40 0 q20 6 40 0 M720 366 q16 -5 32 0 q16 5 32 0 M1080 362 q18 -5 36 0 q18 5 36 0" stroke="#3f6f76" opacity=".7" />
      <path d="M860 352 C900 338 990 336 1050 348 C1010 358 920 360 860 352 Z" opacity=".7" />
      <path d="M200 352 C230 364 300 364 330 352 L322 348 L208 348 Z" strokeWidth="2" />
      <path d="M268 348 L268 330 M262 336 L276 340 M268 322 m-5 0 a5 5 0 1 0 10 0 a5 5 0 1 0 -10 0 M276 340 L318 300 M318 300 L320 330" strokeWidth="1.6" />
      <path d="M190 360 q14 -4 28 0 M312 362 q14 -4 28 0" stroke="#3f6f76" opacity=".7" />
    </g>
  </svg>;
}
