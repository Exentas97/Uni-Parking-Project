import { Link } from 'react-router';
import { MapPin } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/states';

export default function NotFound() {
  return (
    <div className="container-narrow py-24">
      <EmptyState
        icon={<MapPin />}
        title="We couldn’t find that page"
        description="The link may be broken, or the page may have moved."
        action={
          <>
            <Button asChild>
              <Link to="/book">Book a space</Link>
            </Button>
            <Button asChild variant="secondary">
              <Link to="/">Go home</Link>
            </Button>
          </>
        }
      />
    </div>
  );
}
