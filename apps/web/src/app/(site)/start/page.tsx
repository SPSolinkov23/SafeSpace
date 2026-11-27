import { redirect } from 'next/navigation';

/** Older links: starting now happens directly on the chat entry screen. */
export default function StartPage() {
  redirect('/talk');
}
