// Only an explicit marker can restore the in-app privacy page.
export function privacyOriginPath(params){
 const values=params?.getAll('fromPrivacy');
 return values?.length===1&&values[0]==='1'?'/settings/privacy':'';
}
