import { useCxoDemo } from '../../store/CxoDemo.jsx';

/** Hide children when the current role lacks a permission flag. */
export default function PermissionGuard({ flag, children, fallback = null }) {
  const { permissions } = useCxoDemo();
  if (!permissions?.[flag]) return fallback;
  return children;
}