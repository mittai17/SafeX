import type { ThemeConfig } from 'antd';
import { theme } from 'antd';

const themeConfig: ThemeConfig = {
    algorithm: theme.defaultAlgorithm,
    token: {
        fontSize: 14,
        colorPrimary: '#0969da', // GitHub Blue
        colorBgBase: '#ffffff',
        colorBgContainer: '#ffffff',
        colorBorder: '#d0d7de',
        colorText: '#1f2328',
        colorTextSecondary: '#656d76',
        borderRadius: 8,
        fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, sans-serif',
    },
    components: {
        Layout: {
            headerBg: 'transparent',
            bodyBg: 'transparent',
            triggerBg: '#f6f8fa',
        },
        Card: {
            colorBgContainer: 'rgba(255, 255, 255, 0.7)',
            colorBorderSecondary: 'rgba(31, 35, 40, 0.1)',
        },
        Menu: {
            itemBg: 'transparent',
            itemSelectedBg: 'rgba(9, 105, 218, 0.1)',
            itemSelectedColor: '#0969da',
            itemColor: '#1f2328',
        },
        Table: {
            colorBgContainer: 'rgba(255, 255, 255, 0.7)',
            headerColor: '#656d76',
            colorText: '#1f2328'
        },
        Typography: {
            colorTextHeading: '#1f2328',
            colorText: '#24292f'
        },
        Modal: {
            contentBg: '#ffffff',
            headerBg: '#ffffff',
        },
        Input: {
            colorBgContainer: '#ffffff',
            colorBorder: '#d0d7de',
        },
        Select: {
            colorBgContainer: '#ffffff',
            colorBorder: '#d0d7de',
        }
    },
};

export default themeConfig;
