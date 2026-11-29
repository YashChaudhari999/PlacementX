import { useQuery } from '@tanstack/react-query';
import { driveService } from '@/services/drives.service';

export const useDrives = (year?:string) => {
 return useQuery({
 queryKey: ['drives', 'admin', year],
 queryFn: ()=>driveService.getAllDrives(year),
 });
};

export const usePublishedDrives = () => {
 return useQuery({
 queryKey: ['drives', 'student'],
 queryFn: async () => {
 const allDrives = await driveService.getAllDrives();
 return allDrives.filter((d: any) => ['PUBLISHED', 'ACTIVE'].includes(d.status));
 },
 });
};

export const useDriveDetails = (id?: string) => {
 return useQuery({
 queryKey: ['drive', id],
 queryFn: () => driveService.getDriveDetails(id!),
 enabled: !!id,
 });
};
