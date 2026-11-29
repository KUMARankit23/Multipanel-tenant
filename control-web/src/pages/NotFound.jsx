import { Button, EmptyState, Page } from '../components/ui';

export default function NotFound() {
  return (
    <Page>
      <EmptyState icon="explore_off" title="Page not found" body="The page you were looking for does not exist or has moved."
        action={<Button icon="home" to="/dashboard">Go to dashboard</Button>} />
    </Page>
  );
}
