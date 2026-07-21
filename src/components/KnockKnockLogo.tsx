import React from 'react';

interface KnockKnockLogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg' | 'xl';
}

export const KnockKnockLogo: React.FC<KnockKnockLogoProps> = ({ className = '', size = 'md' }) => {
  const dimensions = {
    sm: 'w-8 h-8',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
    xl: 'w-24 h-24'
  }[size];

  return (
    <div className={`relative ${dimensions} ${className} select-none group flex-shrink-0 rounded-2xl overflow-hidden shadow-lg border border-white/10`}>
      <img
        src="/src/assets/images/knock_knock_logo_1784081776552.jpg"
        alt="Knock Knock"
        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
        referrerPolicy="no-referrer"
      />
    </div>
  );
};

export default KnockKnockLogo;
