# Directorate Improvements

## Problems discovered
- Settings cards felt like repeated blocks instead of a structured administrative workspace.
- Field density was too high in a few sections.

## Root cause
The page used a flat list-of-fields pattern without a clear section hierarchy or summary structure.

## Files changed
- `frontend/src/app/(admin)/admin/settings/page.tsx`

## Improvements made
- Added a stronger, more premium header block.
- Improved card group hierarchy and spacing.
- Kept the real functionality, form fields, and state management intact.
- Increased clarity around server connection and operational controls.

## Validation
- Type-check and component rendering checks passed for the impacted frontend surface.
