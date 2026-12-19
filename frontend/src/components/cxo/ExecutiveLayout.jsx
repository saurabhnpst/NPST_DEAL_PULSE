import { useState } from 'react';
import CxoSidebar from './CxoSidebar.jsx';
import CxoTopbar from './CxoTopbar.jsx';
import { Toast } from '../ui.jsx';
import { useCxoDemo } from '../../store/CxoDemo.jsx';

export default function ExecutiveLayout({ children }) {
  const [collapsed, setCollapsed] = useState(false);
  const { toast } = useCxoDemo();

  return (
    <div className={`shell${collapsed ? ' shell-side-collapsed' : ''}`}>
      <CxoSidebar collapsed={collapsed} onToggle={() => setCollapsed((c) => !c)} />
      <main className="main">
        <CxoTopbar />
        <div className="content">{children}</div>
      </main>
      <Toast msg={toast} />
    </div>
  );
}