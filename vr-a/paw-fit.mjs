export const handReach=.12;
export const hitDepth=-.58;
export function chooseHandPose(frame,input,space){
  const grip=input.gripSpace?frame.getPose(input.gripSpace,space):null;
  if(grip&&!grip.emulatedPosition)return grip;
  const ray=input.targetRaySpace?frame.getPose(input.targetRaySpace,space):null;
  return ray&&!ray.emulatedPosition?ray:null;
}
