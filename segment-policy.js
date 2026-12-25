/* Menu segment availability is independent of the interaction switch. */
window.EduvizeMenuSegmentAllowed=(w,h,orientation,style,block)=>
 window.EduvizeNSPPicker.contentAllowed(w,h,orientation,style,block)&&
 Number.isFinite(w)&&Number.isFinite(h)&&Math.min(w,h)>=720&&
 !(w<=1280&&h>=1600);
