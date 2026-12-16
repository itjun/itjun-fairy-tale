// 球心固定，外焰跟随演示的进度摆动。停在同一帧时，火苗的位置也相同。
function fireballFrame(phase){
 const a=Math.round(8*Math.sin(phase)),b=Math.round(7*Math.sin(phase+2)),c=Math.round(6*Math.cos(phase))
 const edge=`M100 202
 C58 202 14 177 12 131 Q11 112 5 97 Q19 102 25 117
 C12 77 ${45+a} 67 ${30+a} ${35+b} Q55 46 55 79
 C76 57 ${54+b} 32 ${101+a} ${11+c} Q85 37 112 53 Q122 58 123 72
 Q${142+c} 59 ${139+c} ${32+a} Q170 52 158 95 Q177 87 ${180+b} ${69+c}
 Q201 104 177 135 Q189 132 194 124 C192 171 146 202 100 202Z`
 return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="400" height="420" viewBox="0 0 200 210">
 <defs>
  <pattern id="p" width="17" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(28)">
   <path d="M2 1L1 13M9 6L8 15M14 0L13 4" stroke="#fff4c7" stroke-width="1.9" stroke-linecap="round" opacity=".33"/>
   <path d="M6 3L5 11M11 5L10 11" stroke="#b63a10" stroke-width="1.2" opacity=".17"/>
  </pattern>
 </defs>
 <g stroke-linecap="round" stroke-linejoin="round">
  <path d="${edge}" fill="#f13b12" stroke="#70230f" stroke-width="5"/>
  <path fill="#ff860c" d="M100 196Q38 195 22 135L40 149Q23 109 44 ${71+b}Q42 94 58 99Q84 83 83 ${43+a}Q88 54 103 72L116 92Q143 86 151 ${60+c}Q162 78 146 112Q165 114 180 ${96+b}Q179 139 154 160L175 149Q148 196 100 196Z"/>
  <path fill="#ffdc30" d="M102 191Q42 187 35 132L51 149Q43 130 55 98L64 118Q92 94 91 ${68+b}L116 110Q134 102 139 87L144 125L162 113Q163 182 102 191Z"/>
  <circle cx="100" cy="125" r="58" fill="#ff8411" stroke="#bd320a" stroke-width="4"/>
  <g transform="rotate(${Math.round(phase*180/Math.PI)} 100 125)">
   <path fill="#ffc51b" d="M48 124Q50 80 104 75L84 88Q128 75 149 119L132 103Q155 148 106 173L117 157Q74 178 57 132L71 145Q58 123 77 101Q57 109 48 124Z"/>
   <path fill="#ffed65" d="M63 126Q68 95 104 90L91 100Q126 91 138 130L125 118Q132 150 97 159L107 149Q81 157 72 135L84 141Q71 123 86 109Z"/>
   <path fill="#fffac1" d="M80 130Q78 116 96 105L95 112Q116 108 120 130L114 126Q112 146 92 143L99 139Q85 140 80 130Z"/>
   <path d="M57 103Q66 87 86 82M121 166L132 158" fill="none" stroke="#ffeb7c" stroke-width="5"/>
  </g>
  <path d="${edge}" fill="url(#p)"/>
  <path d="M34 93L39 80M76 60L83 39M166 113L174 101" fill="none" stroke="#ffce39" stroke-width="4"/>
 </g>
</svg>`).replaceAll("'",'%27')
}
export const fireFrames=Array.from({length:16},(_,i)=>fireballFrame(Math.PI*i/8))
export function weaponSource(attack){
 return attack.kind==='fireball'?fireFrames[0]:'./assets/'+attack.icon+'.webp'
}
