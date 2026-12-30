import { ReactElement } from 'react';
import { LogTable } from '../../components/admin/LogTable';

import { LOGS_ALL } from '../../utils/apis';

import { AdminLayout } from '../../components/layouts/AdminLayout';

const FETCH_INTERVAL = 5 * 1000; // 5 sec

export default function Logs() {
  return <LogTable endpoint={LOGS_ALL} initialPageSize={20} refreshInterval={FETCH_INTERVAL} />;
}

Logs.getLayout = function getLayout(page: ReactElement) {
  return <AdminLayout page={page} />;
};
