import { Browse } from '@/components/browse';
import { frontPage } from '@/lib/shelves';

// Built once per deployment, so the front page arrives with its titles already in it
export const dynamic = 'force-static';

export default function Home() {
  return <Browse {...frontPage()} />;
}
