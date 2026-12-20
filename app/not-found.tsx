import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="grid min-h-[60vh] place-items-center px-4 text-center">
      <div><div className="eyebrow mb-2">404</div><h1 className="text-3xl font-bold">Page not found</h1><p className="mt-2 text-muted">That page does not exist or has not been cached for offline use yet.</p>
        <Link href="/" className="btn btn-primary mt-6">Back to Command Center</Link></div>
    </div>
  );
}
