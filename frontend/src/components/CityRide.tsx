const ink = "#191524",
  lime = "#ceff49",
  pink = "#ff79b7",
  violet = "#7249fb",
  cream = "#fffdf3",
  skin = "#b9613c";
function Spark({ x, y, size }: { x: number; y: number; size: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <path
        className="shine"
        fill={cream}
        d="M0 -28 Q2 -2 21 0 Q2 3 0 28 Q-2 3 -21 0 Q-2 -2 0 -28Z"
      />
    </g>
  );
}
function Skyline() {
  return (
    <>
      <path fill="#b69bff" stroke="none" d="M0 0H700V700H0Z" />
      <circle cx="345" cy="308" r="230" fill="#ffe568" stroke="none" />
      <g fill={cream} strokeWidth="3">
        <path
          className="ride-cloud"
          d="M-40 186H154Q166 168 139 165C139 146 119 133 101 141C89 92 17 101 14 151Q-30 144 -40 186Z"
        />
        <path d="M536 264H740V168Q686 158 669 214C645 190 599 201 591 235Q549 230 536 264Z" />
      </g>
      <g strokeWidth="3">
        {(
          [
            [-13, 290, 87, "#a191ff"],
            [74, 350, 80, "#ffb5d5"],
            [154, 315, 80, "#cfc2ff"],
            [431, 375, 62, "#ffaece"],
            [493, 308, 89, "#fdf6db"],
            [582, 354, 58, "#9a87ff"],
            [640, 283, 67, "#fc99c1"],
          ] as const
        ).map(([x, y, w, c]) => (
          <g key={x} transform={`translate(${x} ${y})`}>
            <path d={`M0 230V0H${w}V230`} fill={c} />
            <path d={`M10 0v-10h${w - 30}v10`} fill={c} />
            <path d={`M${w - 12} 0v210`} opacity=".4" />
            {Array.from({ length: 4 }, (_, i) => (
              <path
                key={i}
                d={`M12 ${18 + i * 34}v14m14 -14v14m14 -14v14`}
                strokeWidth="6"
                strokeLinecap="butt"
              />
            ))}
          </g>
        ))}
        <path
          fill={lime}
          d="M-10 410Q25 385 40 415C55 366 138 376 130 435Q190 413 200 474L466 465Q490 397 555 420C558 368 625 367 630 411Q663 369 715 403V550H-10Z"
        />
        <path
          fill="#37cf8a"
          d="M-10 447Q43 429 73 475Q82 448 113 469L574 493Q590 402 630 447Q655 404 717 432V550H-10Z"
        />
        <path fill="#fdafcc" d="M-10 534L711 468V720H-10Z" />
        <path fill={cream} d="M-10 513L710 460V478L-10 540Z" />
        <path
          d="M-15 672L710 542M71 520L-3 602M620 486L710 524M477 591L711 704"
          fill="none"
        />
      </g>
      <path
        d="M-5 262C91 242 104 35 250 55S405 180 537 156"
        strokeWidth="4"
        strokeDasharray="10 12"
        fill="none"
      />
      <g className="ride-pin">
        <path fill={ink} d="M520 129a54 54 0 1 1 92 32l-54 48-36-70Z" />
        <path fill={lime} d="M509 122a54 54 0 1 1 92 32l-50 49-39-70Z" />
        <path
          fill={ink}
          d="M558 139C509 103 552 83 563 106C584 86 607 120 558 139Z"
        />
      </g>
      <Spark x={150} y={100} size={0.92} />
      <Spark x={116} y={229} size={0.65} />
      <Spark x={450} y={86} size={0.75} />
      <Spark x={626} y={306} size={1} />
    </>
  );
}
function Chair() {
  return (
    <>
      <path
        d="M165 317L201 421H443L501 552H561M434 419L288 532"
        fill="none"
        strokeWidth="16"
      />
      <path
        d="M165 317L201 421H443L501 552H561M434 419L288 532"
        fill="none"
        stroke={lime}
        strokeWidth="7"
      />
      <path d="M170 324L149 288H117" fill="none" strokeWidth="13" />
      <path d="M161 309H229L259 405H198Z" fill={violet} />
      <rect x="221" y="399" width="216" height="18" rx="9" fill={ink} />
      <path d="M458 455L455 539" strokeWidth="13" />
      <circle cx="457" cy="553" r="33" fill={ink} />
      <circle cx="457" cy="553" r="22" fill={cream} />
      <circle cx="457" cy="553" r="8" fill={violet} />
      <g transform="translate(274 479)">
        <circle r="139" fill={ink} />
        <circle r="124" fill={cream} />
        <circle r="114" fill={violet} />
        <g className="ride-wheel">
          {Array.from({ length: 12 }, (_, i) => (
            <path
              key={i}
              transform={`rotate(${i * 30})`}
              d="M0 -112V0"
              strokeWidth="3"
            />
          ))}
          <circle r="39" fill={pink} />
          <path
            fill={lime}
            d="M0-31L8-10 30-10 13 5 19 25 0 14 -19 25 -13 5 -30 -10 -8 -10Z"
            strokeWidth="3"
          />
        </g>
      </g>
    </>
  );
}
export function CityRide() {
  return (
    <div className="city-ride">
      <svg
        viewBox="0 0 700 700"
        role="img"
        aria-label="A wheelchair rider in a pink jacket checks her phone on a sunny city street."
        fill="none"
        stroke={ink}
        strokeWidth="4.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <Skyline />
        <ellipse
          className="ride-shadow"
          cx="339"
          cy="602"
          rx="243"
          ry="17"
          transform="rotate(-5 339 602)"
          fill={ink}
        />
        <g className="rider">
          {/* Far sleeve, hand and phone */}
          <path
            fill={skin}
            d="M384 302L419 268Q419 232 431 239L435 251L459 244Q471 269 454 282L427 316Z"
          />
          <path
            fill={ink}
            d="M430 260L444 204Q445 198 452 199L482 204Q488 205 486 212L472 268Z"
          />
          <path fill={lime} d="M438 262L453 200L488 206L474 269Z" />
          <circle cx="460" cy="211" r="3" fill={ink} />
          <path
            fill={skin}
            d="M456 281Q467 280 477 261C486 245 472 239 465 249L454 264"
          />
          <path
            fill={pink}
            d="M310 251Q354 253 369 289L405 267L439 308Q383 383 321 339Z"
          />
          <path d="M396 274L430 319M369 289L361 302" />
          {/* Trouser legs and chunky sneaker */}
          <path
            fill="#4833a3"
            d="M285 347Q428 288 465 331L529 481L461 508L389 392L274 405Z"
          />
          <path
            fill="#6244df"
            d="M224 336L299 296L334 341Q432 307 449 355L505 497L442 520L380 392Q317 410 254 393Z"
          />
          <path
            d="M339 354Q417 329 430 360L482 494M381 392L401 381M427 471L456 478"
            strokeWidth="3"
          />
          <path fill={cream} d="M442 506L504 483L513 512L460 531Z" />
          <path
            fill={lime}
            d="M456 518Q466 503 485 508L506 491Q521 483 524 500Q536 511 563 505C593 501 600 531 584 539L484 557Z"
          />
          <path
            fill={cream}
            d="M471 544Q544 536 594 522L597 538Q547 554 482 561Z"
          />
          <path
            d="M523 510L532 500M539 514L548 505M476 520L488 532L503 518"
            strokeWidth="3"
          />
          <Chair />
          {/* Hair and face */}
          <path
            fill={ink}
            d="M281 140C257 45 162 74 172 126C112 155 172 219 223 170Q211 215 268 222L322 165Z"
          />
          <path
            d="M182 113Q198 85 226 102M169 147Q173 167 194 163"
            stroke="#957bfd"
            strokeWidth="3"
          />
          <path
            fill={skin}
            d="M268 177L253 236L301 266L311 224Q345 230 346 204L358 199L345 178Q344 139 314 133Z"
          />
          <path
            fill={ink}
            d="M252 213Q203 202 237 137C274 68 361 127 340 151Q301 147 297 178L287 205L271 187Z"
          />
          <path
            d="M333 174V180M327 165L335 164M344 209Q336 211 331 206M310 224L294 218"
            strokeWidth="3.5"
          />
          <path fill={ink} d="M310 224L293 217L307 238Z" />
          <ellipse
            cx="321"
            cy="194"
            rx="8"
            ry="4"
            stroke="none"
            fill="#ff8664"
          />
          <path fill={lime} d="M257 181Q249 92 325 125Q266 118 275 188Z" />
          <ellipse cx="271" cy="184" rx="25" ry="30" fill={lime} />
          <ellipse cx="267" cy="184" rx="12" ry="17" fill={cream} />
          {/* Jacket */}
          <path
            fill={pink}
            d="M230 264C149 251 178 196 248 211Q275 220 306 236Q336 234 345 271L360 334Q329 360 247 331L211 320Z"
          />
          <path d="M196 235Q249 232 277 255M308 240L332 333M311 255L304 282M326 254L341 277" />
          <path
            fill={cream}
            d="M325 298h9v8h8v9h-8v8h-9v-8h-8v-9h8Z"
            strokeWidth="2.5"
            transform="rotate(-12 330 310)"
          />
          <path
            fill={skin}
            d="M146 383L136 423Q128 447 140 451Q151 466 166 446L181 423L182 392Z"
          />
          <path d="M142 450L152 430M155 450L164 434" strokeWidth="3" />
          <path
            fill={pink}
            d="M274 275Q257 234 219 255C155 291 131 333 129 390L188 404Q204 360 247 335Q279 316 274 275"
          />
          <path fill={pink} d="M130 377L196 394L190 411L126 395Z" />
          <path
            d="M186 360L211 350M147 370L167 377M234 317L246 335"
            strokeWidth="3"
          />
          <path d="M139 339Q164 290 212 271" stroke={cream} strokeWidth="9" />
        </g>
        <Spark x={85} y={453} size={1.12} />
        <Spark x={577} y={396} size={0.8} />
        <Spark x={611} y={584} size={1.16} />
        <path
          d="M473 172L481 153M495 182L510 171M499 196L516 194M69 497L108 493M43 510L101 505"
          strokeWidth="5"
        />
      </svg>
    </div>
  );
}
