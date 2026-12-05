import React from "react";

export function AppIcon({ icon }: { icon: string }) {
  if (icon.startsWith("/")) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- mała ikona z public/, bez optymalizacji
      <img src={icon} alt="" aria-hidden="true" width={20} height={20} className="app-icon" />
    );
  }
  return <span aria-hidden="true">{icon}</span>;
}
