// 머리줄 드롭다운(＋·계정·공간·⋮)이 함께 쓰는 열고 닫기 (app/Header에서 뗐다 - P87 SPL5 계정 칸도 같은 것을 쓴다)
import { useEffect, useRef, useState } from 'react';

/** 바깥을 누르거나 ESC면 닫히는 드롭다운 */
export function useDropdown() {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  /** body로 옮겨 그린 것(둥근 ＋와 그 목록)도 안쪽으로 본다 */
  const portalRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current && !ref.current.contains(t) && !portalRef.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);
  return { open, setOpen, ref, portalRef };
}
