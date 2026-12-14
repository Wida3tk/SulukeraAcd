/* Ethraa shared pieces: inline icons and one confirmation dialog, used by the student pages and administration. No network, no data. */
(function(root){
  const P={
    activity:'<path d="M3 12h4l3-8 4 16 3-8h4"/>','arrow-left':'<path d="M20 12H4M10 6l-6 6 6 6"/>','arrow-right':'<path d="M4 12h16M14 6l6 6-6 6"/>','arrows-shuffle':'<path d="M3 7h4l10 10h4M3 17h4l3-3M14 10l3-3h4M18 4l3 3-3 3M18 14l3 3-3 3"/>',
    bolt:'<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',bookmark:'<path d="M6 4h12v17l-6-4-6 4z"/>',books:'<path d="M5 4h5v16H5zM10 4h5v16h-5M16 6l4-1 2 14-4 1z"/>',bulb:'<path d="M9 18h6M10 21h4M8 15a6 6 0 1 1 8 0c-.7.700-1 1.500-1 3H9c0-1.500-.3-2.300-1-3z"/>',
    'calendar-event':'<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h3v3H8z"/>',cards:'<path d="M4 7h11v14H4zM8 7V3h12v14h-5"/>',check:'<path d="M5 12l5 5 9-10"/>','circle-check':'<circle cx="12" cy="12" r="9"/><path d="M8 12l3 3 5-6"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    'cloud-off':'<path d="M7 18a4 4 0 0 1-.5-8A6 6 0 0 1 17 9a4.500 4.500 0 0 1 1 9zM4 4l16 16"/>',confetti:'<path d="M4 20l5-12 7 7zM14 4v2M19 9h2M18 4l-2 3M13 9c1-2 3-2 4-1M16 12c2-1 3 0 4 1"/>','external-link':'<path d="M11 6H5v13h13v-6M10 14L20 4M15 4h5v5"/>','file-certificate':'<path d="M6 3h9l4 4v14H6zM9 9h5M9 13h6M9 17h3"/>','file-text':'<path d="M6 3h9l4 4v14H6zM9 9h5M9 13h6M9 17h6"/>',
    flag:'<path d="M5 21V4h13l-3 5 3 5H5"/>',flame:'<path d="M12 3c1 4 6 6 6 11a6 6 0 0 1-12 0c0-2 1-4 2-5 0 2 1 3 2 3 1-3 0-6 2-9z"/>','help-circle':'<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.300-1 .7-1 1.700M12 17h.01"/>','info-circle':'<circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/>',
    leaf:'<path d="M5 20c0-9 5-14 15-15 0 10-5 14-12 13M5 20c2-5 5-8 9-10"/>','map-pin':'<path d="M12 21c4-5 7-8 7-11a7 7 0 0 0-14 0c0 3 3 6 7 11z"/><circle cx="12" cy="10" r="2.500"/>',pin:'<path d="M9 4h6l-1 6 3 3H7l3-3zM12 13v7"/>','player-play':'<path d="M7 4l13 8-13 8z"/>',plus:'<path d="M12 5v14M5 12h14"/>',
    presentation:'<path d="M3 4h18M5 4v11h14V4M12 15v5M9 20h6"/>',refresh:'<path d="M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5"/>',rotate:'<path d="M4 4v5h5M4.500 9a8 8 0 1 1-.5 5"/>',speakerphone:'<path d="M4 9v6h4l9 5V4L8 9zM20 10v4"/>',sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M19 5l-2 2M7 17l-2 2"/>',
    'target-arrow':'<circle cx="11" cy="13" r="8"/><circle cx="11" cy="13" r="3.500"/><path d="M11 13l9-9M16 4h4v4"/>',trash:'<path d="M4 7h16M9 7V4h6v3M6 7l1 14h10l1-14M10 11v6M14 11v6"/>',trophy:'<path d="M8 4h8v7a4 4 0 0 1-8 0zM8 6H4c0 3 1 5 4 5M16 6h4c0 3-1 5-4 5M12 15v4M8 20h8"/>',users:'<circle cx="9" cy="8" r="3.500"/><path d="M3 20c0-4 3-6 6-6s6 2 6 6M16 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2 1 3 3 3 5.500"/>',x:'<path d="M6 6l12 12M18 6L6 18"/>',
    star:'<path d="M12 3l2.700 5.800 6.300.7-4.700 4.300 1.300 6.200-5.600-3.200L6.400 20l1.300-6.200L3 9.500l6.300-.7z"/>'
  };
  const icon=name=>`<svg class="eth-i" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name]||P.star}</svg>`;
  // Resolves true only when the person presses the confirming button.
  function ask(text,yes,no='رجوع'){
    return new Promise(done=>{
      const box=document.createElement('dialog');box.className='eth-ask';box.dir='rtl';box.setAttribute('aria-label',text);
      const p=document.createElement('p'),row=document.createElement('div'),ok=document.createElement('button'),back=document.createElement('button');
      p.textContent=text;ok.textContent=yes;back.textContent=no;ok.type=back.type='button';ok.className='is-yes';row.append(ok,back);box.append(p,row);
      let answer=false;ok.onclick=()=>{answer=true;box.close();};back.onclick=()=>box.close();
      box.onclose=()=>{box.remove();done(answer);};
      document.body.append(box);box.showModal();back.focus();
    });
  }
  root.EthraaKit={icon,ask};
})(window);
