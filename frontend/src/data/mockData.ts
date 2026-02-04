export const mockInfrastructure = [
    { type: 'Server', alarms: 215, devices: 29, problematic: 7 },
    { type: 'Router', alarms: 2, devices: 2, problematic: 0 },
    { type: 'Switch', alarms: 1, devices: 2, problematic: 1 },
    { type: 'Desktop', alarms: 8, devices: 3, problematic: 2 },
    { type: 'Firewall', alarms: 0, devices: 0, problematic: 0 },
    { type: 'DomainController', alarms: 49, devices: 2, problematic: 2 },
];

export const mockRecentAlarms = [
    { id: '1004', source: 'Microsoft-Windows-Resource-Exhaustion', message: 'Memory limit exceeded', severity: 'Critical', time: '10:45 AM' },
    { id: '4625', source: 'Microsoft-Windows-Security-Auditing', message: 'Failed login attempt detected', severity: 'Attention', time: '10:42 AM' },
    { id: '1014', source: 'DNS-Client-Events', message: 'Name resolution timed out', severity: 'Trouble', time: '10:40 AM' },
    { id: '6002', source: 'MSExchange Mid-Tier Storage', message: 'Availability dropped below 99%', severity: 'Critical', time: '10:35 AM' },
    { id: '700', source: 'NTDS ISAM', message: 'Database engine stopped', severity: 'Service Down', time: '10:15 AM' },
];

export const mockCpuUtilization = [
    { name: 'OPM-SRV-01', value: 97, status: 'critical' },
    { name: 'HP-Printer-MB', value: 35, status: 'clear' },
    { name: 'K16-Desktop', value: 11, status: 'clear' },
    { name: 'OPM-DB-02', value: 30, status: 'clear' },
    { name: 'HP-DL380', value: 4, status: 'clear' },
];

export const mockDiskUsage = [
    { name: 'vCenter-01', volume: 'C:\\Label', usage: 96, status: 'critical' },
    { name: 'Opm-Web', volume: 'C:', usage: 95, status: 'critical' },
    { name: 'Opm-Sql', volume: 'D:', usage: 72, status: 'attention' },
    { name: 'HP-Proxy', volume: 'C:', usage: 52, status: 'clear' },
    { name: 'opm-svc', volume: 'E:', usage: 48, status: 'clear' },
];

export const heatMapData = [
    { value: 33, name: 'Clear', itemStyle: { color: '#52c41a' } },
    { value: 5, name: 'Critical', itemStyle: { color: '#f5222d' } },
    { value: 8, name: 'Attention', itemStyle: { color: '#faad14' } },
    { value: 2, name: 'Service Down', itemStyle: { color: '#722ed1' } },
    { value: 1, name: 'Trouble', itemStyle: { color: '#fa8c16' } },
];
