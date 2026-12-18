import { Icon } from '@/components/Icon';
import { renderMarkdown } from '@/lib/markdown';
import styles from './EditorialSections.module.css';

export function TrustText({ heading, body, headingId }: { heading: string; body: string; headingId: string }) {
  const lines = body.split(/\r?\n/).filter((line) => line.trim());
  const list = lines.length > 0 && lines.every((line) => /^\s*[-*] /.test(line));
  return <section className={`ui-container ${styles.section}`} aria-labelledby={heading ? headingId : undefined}>
    {heading && <div className={styles.head}><h2 id={headingId}>{heading}</h2></div>}
    {list ? <ul className={styles.trust}>{lines.map((line, i) => <li key={i}><span className={styles.trustIcon}><Icon name={(['shield-check', 'home', 'truck'] as const)[i % 3]} /></span><div className="ui-prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(line.replace(/^\s*[-*] /, '')) }} /></li>)}</ul> : <div className="ui-prose" dangerouslySetInnerHTML={{ __html: renderMarkdown(body) }} />}
  </section>;
}
