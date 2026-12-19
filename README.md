# TAG — Tag Along to the Future

Responsive public website and private member portal for the TAG pre-launch project.

## Implemented
- Supabase email/password registration, login, email confirmation and password reset pages.
- Private member dashboard backed by Supabase profiles, purchase records and wallet records.
- Role-protected admin dashboard for member records and purchase review.
- Postgres tables, indexes, row-level security, admin role checks and purchase-status audit trigger.
- Public site retains the official TAG logo and planned 5 January 2027 date.

## Pre-launch restrictions
TAG is pre-launch. The mint has not been created. Purchases, wallet payments, token transfers and staking remain disabled. No funds should be accepted until legal, custody, treasury, payment verification, security and applicable regulatory requirements have been reviewed. Admin approval changes an internal record only; it does not transfer funds or tokens or independently verify a blockchain transaction.

## Backend security
Supabase Auth handles identity. All application tables have row-level security. Admin permissions come from the user_roles table, never editable user metadata. The browser uses only the Supabase publishable key; never place a service-role key or wallet private key in this repository.

## First administrator
Create and confirm your own account, then assign admin to that verified auth user UUID in the Supabase SQL editor:
INSERT INTO public.user_roles(user_id, role) VALUES ('YOUR_AUTH_USER_UUID', 'admin') ON CONFLICT DO NOTHING;
Sign in again to access admin.html. Do not grant admin to unverified users.

## Supabase Auth URL configuration
Set the Site URL and allowed redirects to https://trademonarchcodes.github.io/tag-crypto-platform and the member.html and reset-password.html paths on that origin.

## Not yet implemented
Solana wallet adapter and on-chain verification, sale opening, treasury wallet publication, token mint/distribution, staking program, production MFA and external monitoring.

Designed & Developed by Devlyon.
