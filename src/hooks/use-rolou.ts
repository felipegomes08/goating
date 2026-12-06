import { useEffect, useState } from "react";

/**
 * Se a página já rolou além de `limite` px. Volta a false só perto do topo, pra o cabeçalho que
 * encolhe não ficar piscando quando o próprio encolhimento mexe na rolagem.
 */
export function useRolou(limite = 24) {
  const [rolou, setRolou] = useState(false);

  useEffect(() => {
    const medir = () => {
      const y = window.scrollY;
      setRolou((antes) => (antes ? y > 4 : y > limite));
    };
    medir();
    window.addEventListener("scroll", medir, { passive: true });
    return () => window.removeEventListener("scroll", medir);
  }, [limite]);

  return rolou;
}
