import { NavLink } from '../../router.jsx';
import { EXECUTIVE_NAV } from '../../config/roleConfig.js';
import BrandLockup from '../Brand.jsx';
import { useCxoDemo } from '../../store/CxoDemo.jsx';

export default function CxoSidebar({ collapsed, onToggle }) {
  const { role } = useCxoDemo();

  return (
    <aside className={`side${collapsed ? ' side-collapsed' : ''}`}>
      <div className="brand"><BrandLockup /></div>
      <div className="vtag">Executive · {role}</div>
      <nav aria-label="Executive" className="navgroup">
        <div className="navlabel">Overview</div>
        {EXECUTIVE_NAV.map((n) => (
          <NavLink
            key={n.path}
            to={n.path}
            end={n.end}
            className={({ isActive }) => (isActive ? 'nav-a on' : 'nav-a')}
          >
            {n.label}
          </NavLink>
        ))}
        <a className="nav-a" href="#/">Workflow portal</a>
      </nav>
      <button type="button" className="nav-a cxo-collapse" onClick={onToggle} aria-pressed={collapsed}>
        {collapsed ? 'Expand menu' : 'Collapse menu'}
      </button>
    </aside>
  );
}