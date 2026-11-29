import React, { createContext, useContext, useEffect, useState } from 'react';
import type { Socket } from 'socket.io-client';
import { io } from 'socket.io-client';
import { useAuthStore } from '@/stores/authStore';
import toast from 'react-hot-toast';
import { useQueryClient } from '@tanstack/react-query';

interface SocketContextType {
 socket: Socket | null;
 isConnected: boolean;
}

const SocketContext = createContext<SocketContextType>({
 socket: null,
 isConnected: false,
});

export const useSocket = () => useContext(SocketContext);

export const SocketProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
 const { user, token } = useAuthStore();
 const [socket, setSocket] = useState<Socket | null>(null);
 const [isConnected, setIsConnected] = useState(false);
 const queryClient = useQueryClient();

 // Use stable primitive values as deps to avoid reconnect loops on every render
 const userId = user?.id;

 useEffect(() => {
 if (!token || !userId) {
 return;
 }

 const socketUrl = import.meta.env.VITE_API_URL?.replace(/\/api\/?$/, '') || 'http://localhost:5000';

 const newSocket = io(socketUrl, {
 auth: { token },
 reconnection: true,
 reconnectionAttempts: 5,
 reconnectionDelay: 2000,
 reconnectionDelayMax: 10000,
 });

 newSocket.on('connect', () => {
 setIsConnected(true);
 // A reconnect may have missed events, so always reconcile active queries.
 queryClient.invalidateQueries();
 });

 newSocket.on('disconnect', () => {
 setIsConnected(false);
 });

 newSocket.on('connect_error', (err) => {
 console.warn('Socket connection error:', err.message);
 });

 let refreshTimer: ReturnType<typeof setTimeout> | undefined;
 let refreshAnalytics = false;
 newSocket.on('data:changed', (event?: {path?: string}) => {
   const path = event?.path;
   if (path?.startsWith('/api/admin/analytics/explorer/preferences')) return;
   refreshAnalytics ||= !path || /^\/api\/(?:hr|student|admin)(?:\/|$)/.test(path)
     && !/\/(?:notifications|calendar)(?:\/|$)/.test(path);
   clearTimeout(refreshTimer);
   refreshTimer = setTimeout(() => {
     const includeExplorer = refreshAnalytics;
     refreshAnalytics = false;
     void queryClient.invalidateQueries({
       predicate: (query) => includeExplorer ||
         query.queryKey[0] !== 'analytics' || query.queryKey[1] !== 'explorer',
     });
   }, 250);
 });

 // Global listener for new notifications to trigger toast
 newSocket.on('notification:new', (notification) => {
 // Use react-hot-toast for a global popup
 toast(
 (t) => (
 <div
 className="flex flex-col cursor-pointer"
 onClick={() => {
 if (notification.actionUrl) window.location.href = notification.actionUrl;
 toast.dismiss(t.id);
 }}
 >
 <strong className="text-sm font-semibold">{notification.title}</strong>
 <span className="text-sm text-muted-foreground line-clamp-2">{notification.message}</span>
 </div>
 ),
 {
 duration: 5000,
 position: 'top-right',
 style: {
 borderLeft:
 notification.priority === 'HIGH' ? '4px solid #ef4444' : '4px solid #3b82f6',
 },
 }
 );
 });

 setSocket(newSocket);

 return () => {
 clearTimeout(refreshTimer);
 newSocket.disconnect();
 setSocket(null);
 setIsConnected(false);
 };
 // Depend only on stable primitives, not the whole user object
 }, [token, userId, queryClient]);

 return (
 <SocketContext.Provider value={{ socket, isConnected }}>
 {children}
 </SocketContext.Provider>
 );
};
