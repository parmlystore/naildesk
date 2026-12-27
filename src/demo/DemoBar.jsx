import React from 'react';

// Thin bar shown on the public demo so nobody mistakes it for a real studio.
export function DemoBar() {
  return (
    <div style={{ background: '#2A2118', color: '#F4EBDA', padding: '10px 16px', fontSize: 15, textAlign: 'center', lineHeight: 1.5 }}>
      <strong>NailDesk demo.</strong> A pretend studio with sample data. Click around and try things. Nothing is saved.{' '}
      <a href="https://naildesk.shop/#pricing" style={{ color: '#E8C97A', fontWeight: 600, textDecoration: 'underline' }}>Get your own →</a>
    </div>
  );
}
