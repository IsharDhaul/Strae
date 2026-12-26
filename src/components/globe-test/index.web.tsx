import { EmptyState } from '@/components/ui/states';

// Mapbox only runs in our iPhone build, so the web version never imports it.
export function GlobeTest() {
  return (
    <EmptyState
      title="The globe only runs on iPhone"
      message="Open this screen in Strae's development build to see it."
    />
  );
}
