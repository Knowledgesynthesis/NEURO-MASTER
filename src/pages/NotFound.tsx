import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-2xl font-bold">Page not found</h1>
      <p className="mt-2 text-muted-foreground">That link does not match a page here.</p>
      <Link to="/" className="mt-4 inline-block rounded-xl bg-primary px-4 py-2 font-medium text-primary-foreground">Go home</Link>
    </div>
  );
}
