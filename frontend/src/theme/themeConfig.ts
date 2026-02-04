import type { ThemeConfig } from 'antd';
import { theme } from 'antd';

const themeConfig: ThemeConfig = {
    algorithm: theme.darkAlgorithm,
    token: {
        fontSize: 14,
        colorPrimary: '#58a6ff', // GitHub Blue
        colorBgBase: '#0d1117',
        colorBgContainer: '#161b22',
        colorBorder: '#30363d',
        borderRadius: 8,
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    },
    components: {
        Layout: {
            colorBgHeader: 'transparent',
            colorBgBody: 'transparent',
            colorBgTrigger: '#161b22',
        },
        Card: {
            colorBgContainer: 'rgba(22, 27, 34, 0.6)',
            colorBorderSecondary: 'rgba(240, 246, 252, 0.1)',
        },
        Menu: {
            colorItemBg: 'transparent',
            colorItemBgSelected: 'rgba(88, 166, 255, 0.15)',
            colorItemTextSelected: '#58a6ff',
        },
        Table: {
            colorBgContainer: 'rgba(22, 27, 34, 0.6)',
            colorTextHeading: '#8b949e',
        }
    },
};

export default themeConfig;
