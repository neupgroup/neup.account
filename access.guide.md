# Account Access Model

This guide describes the current account-owned permission model. `Account` owns members and assets; every access grant is scoped to one parent account, one member, and one asset.

## Member

`members` records which account belongs to a parent account's team.

- `id`: UUID primary key.
- `parent_id`: owning account; references `accounts.id`.
- `account_id`: member account; references `accounts.id`.
- `status`: `MemberStatus` (`invited`, `active`, `inactive`, `paused`).
- `role`: `MemberRole` (`self`, `owner`, `guardian`, `manager`, `assistant`, `dependent`).
- `details`: member metadata.
- `added_on`: membership creation time.

The `(parent_id, account_id)` pair is unique. An account can belong to different parent accounts through separate member rows.
`owner` is reserved for one owner membership on a brand account, and `guardian` is reserved for one guardian membership on a dependent account. Individual `self` authority is derived from the authenticated account ID and cannot be invited or removed as a team member. Dependent accounts have a separate `dependent` root role; their authorized team members use `manager` or `assistant`.

## Asset

`assets` records resources owned by an account. Exactly one of the asset reference columns identifies the resource.

- `id`: UUID primary key.
- `parent_id`: owning account; references `accounts.id`.
- `asset_account_id`: optional account reference.
- `asset_application_id`: optional application reference.
- `asset_connection_id`: optional connection reference.
- `status`: asset status, defaulting to `active`.
- `added_on`: asset creation time.

Composite unique keys include `parent_id` so access grants cannot bind an asset from another parent account.

## Access

`access` grants a member a role on an asset.

- `id`: UUID primary key.
- `account_id`: membership row used as the grant subject.
- `member_id`: membership row for the grantee; references `members.id`.
- `member_account_id`: grantee account; references `accounts.id` and the matching parent membership.
- `asset_id`: asset row; references `assets.id` under the same parent account.
- `asset_account_id`, `asset_application_id`, `asset_connection_id`: typed asset references that must match the referenced asset row.
- `parent_id`: owning account; scopes the member, grant, and asset relationships.
- `role_id`: assigned role.
- `status`: grant state. Role names and permissions are read from the assigned role through `role_id`.
- `assigned_on`: grant creation time.

Composite foreign keys enforce that the member and asset both belong to `parent_id`. This prevents cross-account asset grants.

## Assignment flow

1. Ensure a `members` row exists for the member account under the owning account.
2. Ensure an `assets` row exists for the account, application, or connection under that same owner.
3. Create an `access` row containing the membership ID, member account ID, asset ID, typed asset reference, parent account ID, and role ID.
4. Read grants through account-scoped membership and asset relationships.
