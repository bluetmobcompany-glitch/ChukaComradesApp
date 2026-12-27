-- Allow a landlord to update only their own hostel rows.
-- Matches the Firebase JWT claim checks used by the existing SELECT policies.
-- This policy is required for UPDATE ... SELECT queries to return the updated row.

drop policy if exists "Landlords update own hostels" on public.landlord_hostels;

create policy "Landlords update own hostels"
on public.landlord_hostels
for update
to anon, authenticated
using (
  landlord_id = (auth.jwt() ->> 'sub')
  and (auth.jwt() ->> 'iss') = 'https://securetoken.google.com/chuka-comrades-app'
  and (auth.jwt() ->> 'aud') = 'chuka-comrades-app'
)
with check (
  landlord_id = (auth.jwt() ->> 'sub')
  and (auth.jwt() ->> 'iss') = 'https://securetoken.google.com/chuka-comrades-app'
  and (auth.jwt() ->> 'aud') = 'chuka-comrades-app'
);
