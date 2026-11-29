import api from '@/lib/api';

export const driveService = {
 getAllDrives: async (year?:string) => {
 const res = await api.get('/admin/drives',{params:{academic_year:year}});
 return res.data;
 },
 getDriveDetails: async (id: string) => {
 const res = await api.get(`/admin/drives/${id}`);
 return res.data;
 },
};
