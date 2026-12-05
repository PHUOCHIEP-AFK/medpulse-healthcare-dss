export function MedPulseLogo({ sidebar = false }: { sidebar?: boolean }) {
  return <>
    <img className="medpulse-brand-mark" src="/medpulse-mark.svg"
      width={sidebar ? 42 : 72} height={sidebar ? 42 : 72} alt="" />
    {sidebar && <div className="brand-name"><strong>Med<span>Pulse</span></strong><small>HEALTHCARE DSS</small></div>}
  </>;
}
