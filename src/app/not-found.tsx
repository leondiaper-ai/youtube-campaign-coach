import Lost from '@/components/ui/Lost';

export const metadata = { title: 'Page not found' };

export default function NotFound() {
  return <Lost title="Nothing here." line="The link may be old, or missing its last few letters. Check it, or go back to where you were." label="Go back" />;
}
