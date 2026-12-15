/* The menu needs the same space in both NSP interaction modes. */
window.EduvizeMenuSegmentAllowed=(w,h,orientation,style,block)=>
 window.EduvizeNSPPicker.contentAllowed(w,h,orientation,style,block)&&
 window.EduvizeNSPLayouts.interactionAllowed(w,h,'menu','nsp');
