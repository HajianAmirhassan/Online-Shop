import Link from 'next/link';
import { getCategoryTree } from '@/lib/catalog';
import { messages } from '@/lib/messages';

/** The 404 body, shared by the shop's not-found boundary and the root one: a way on instead of a dead end. */
export async function NotFoundBody() {
  const categories = await getCategoryTree().catch(() => []);
  return (
    <div className="ui-container ui-section ui-stack">
      <h1 className="ui-heading-2">{messages.notFoundTitle}</h1>
      <p className="ui-text-muted">{messages.notFoundHelp}</p>
      {categories.length > 0 && (
        <nav aria-label={messages.categories}>
          <ul className="ui-cluster ui-chips">
            {categories.map((category) => (
              <li key={category.slug}>
                <Link href={category.path}>{category.name}</Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
      <p>
        <Link href="/">{messages.notFoundBack}</Link>
      </p>
    </div>
  );
}
