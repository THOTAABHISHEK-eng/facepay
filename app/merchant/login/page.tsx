import { redirect } from 'next/navigation';

export default function MerchantLoginRedirect() {
  redirect('/login');
}
