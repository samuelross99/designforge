import { redirect } from 'next/navigation';

/**
 * /runs route - redirects to homepage where runs list is displayed
 */
export default function RunsPage() {
  redirect('/');
}
