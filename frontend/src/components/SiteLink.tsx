import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

/** A router link, or a plain link when the target is on the other site (config/sites). */
export function SiteLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  return /^https?:\/\//.test(href) ? (
    <a href={href} className={className}>
      {children}
    </a>
  ) : (
    <Link to={href} className={className}>
      {children}
    </Link>
  );
}
