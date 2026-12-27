import { adminMessages } from '@/lib/admin/messages';
import { BlogEditor } from '../BlogEditor';
import { requireAdmin } from '@/lib/admin/api';

export default async function NewBlogPostPage() {
  const { perms } = await requireAdmin();
  return (
    <>
      <h1 className="ui-heading-2">{adminMessages.blog.newPost}</h1>
      <BlogEditor canUpload={Boolean(perms?.includes('Site.Update'))} />
    </>
  );
}
