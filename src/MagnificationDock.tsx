import { Children, type ReactNode, useRef } from 'react';
import { motion, type MotionValue, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';

function DockItem({children, pointer}: {children:ReactNode;pointer:MotionValue<number>}) {
  const ref = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  const target = useTransform(pointer, (x) => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect || reduced) return 1;
    const distance = Math.abs(x - rect.left - rect.width / 2);
    return 1 + .16 * Math.max(0, 1 - distance / 90);
  });
  const scale = useSpring(target, {mass:.1, stiffness:150, damping:12});
  return <div ref={ref} className="dock-slot"><motion.div style={{scale}}>{children}</motion.div></div>;
}

export default function MagnificationDock({children}: {children:ReactNode}) {
  const pointer = useMotionValue(Infinity);
  return <div className="magnification-dock" role="group" aria-label="Appearance and navigation"
    onPointerMove={(event) => { if (event.pointerType === 'mouse') pointer.set(event.clientX); }}
    onPointerLeave={() => pointer.set(Infinity)}>
    {Children.map(children, (child) => <DockItem pointer={pointer}>{child}</DockItem>)}
  </div>;
}
