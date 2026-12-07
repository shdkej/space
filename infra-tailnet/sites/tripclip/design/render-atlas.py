import bpy, math, numpy as np
from pathlib import Path
from mathutils import Vector
from math import sin, cos, pi
out=Path(__file__).resolve().parent.parent / 'dist' / 'assets'
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'; scene.cycles.samples=32; scene.cycles.use_denoising=True
scene.render.resolution_x=1050; scene.render.resolution_y=740; scene.render.resolution_percentage=100
scene.render.film_transparent=True
scene.view_settings.view_transform='AgX'
scene.world=bpy.data.worlds.new('Window daylight');scene.world.use_nodes=True
scene.world.node_tree.nodes.get('Background').inputs[0].default_value=(.88,.91,1,1)
scene.world.node_tree.nodes.get('Background').inputs[1].default_value=.47
def material(name,color,rough=.75,metal=0):
    m=bpy.data.materials.new(name);m.diffuse_color=(*color,1);m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF');p.inputs['Base Color'].default_value=(*color,1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
    return m
def matimage(name,image):
    m=material(name,(.75,.73,.65));t=m.node_tree.nodes.new('ShaderNodeTexImage');t.image=image
    m.node_tree.links.new(t.outputs['Color'],m.node_tree.nodes.get('Principled BSDF').inputs['Base Color'])
    return m
# A hand-drawn street plan printed across a single sheet, continuous over five creases.
h,w=700,1100
yy,xx=np.mgrid[0:h,0:w];u=xx/w;v=yy/h
im=np.empty((h,w,4),np.float32);im[:]=(.81,.77,.65,1)
X=(u+.074*np.sin(5*v)+.28*v)*18;Y=(v-.38*u+.026*np.sin(8*u))*13
blocks=(np.sin(np.floor(X)*5.9+np.floor(Y)*7.9)+1)*.5
for ch,n in enumerate([.1,.12,.1]):im[:,:,ch]+=blocks*n
park=((u-.09)**2/.023+(v-.58)**2/.055<1)|((u-.80)**2/.024+(v-.82)**2/.031<1)|((u-.75)**2/.03+(v-.1)**2/.031<1)
im[park]=(.51,.63,.46,1)
road=(abs((X+.5)%1-.5)<.047)|(abs((Y+.5)%1-.5)<.058)
im[road]=(.98,.96,.87,1)
artery=abs(v-.52-.19*np.sin(u*6.1));im[artery<.021]=(.71,.62,.46,1);im[artery<.014]=(.99,.89,.64,1)
river=abs(u-.39-.11*np.sin(v*8+.4)-.15*v);im[river<.043]=(.75,.83,.74,1);im[river<.035]=(.36,.59,.61,1)
trail=abs(v-.31-.5*u+.08*np.sin(u*12))
im[(trail<.0037)&(u>.16)&(u<.71)&((np.floor(u*91)%2)==0)]=(.66,.24,.13,1)
im[(u<.025)|(u>.975)|(v<.038)|(v>.962)]=(.97,.94,.85,1)
img=bpy.data.images.new('Printed street map',width=w,height=h,alpha=True);img.pixels.foreach_set(im.ravel());img.pack()
mapmat=matimage('Matte printed paper',img)
xs=[-3.25,-2.27,-1.29,-.31,.67,1.65,2.63]
zs=[.08,.88,.055,.86,.055,.80,.08]
verts=[];faces=[]
for x,z in zip(xs,zs):
    for y in (-1.48,1.48):verts.append((x,y,z))
for i in range(len(xs)-1):faces.append((2*i,2*i+2,2*i+3,2*i+1))
def mesh(name,vs,fs,m):
    me=bpy.data.meshes.new(name);me.from_pydata(vs,[],fs);me.update();o=bpy.data.objects.new(name,me);bpy.context.collection.objects.link(o);o.data.materials.append(m);return o
sheet=mesh('Accordion fold',verts,faces,mapmat);uv=sheet.data.uv_layers.new()
for loop in sheet.data.loops:
    idx=loop.vertex_index;uv.data[loop.index].uv=((idx//2)/6,idx%2)
thick=sheet.modifiers.new('Paper edge','SOLIDIFY');thick.thickness=.025
bevel=sheet.modifiers.new('Creases','BEVEL');bevel.width=.025;bevel.segments=3
paper=material('Warm photographic stock',(.93,.90,.80))
metal=material('Polished pin',(.74,.76,.77),.23,1)
red=material('Vermilion enamel',(.67,.062,.023),.23)
def rod(name,start,end,r,mat):
    a,b=Vector(start),Vector(end);d=b-a
    bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=r,depth=d.length,location=(a+b)/2)
    obj=bpy.context.object;obj.name=name;obj.rotation_euler=d.to_track_quat('Z','Y').to_euler();obj.data.materials.append(mat)
def ball(name,center,r,mat):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64,ring_count=32,radius=r,location=center)
    obj=bpy.context.object;obj.name=name;obj.data.materials.append(mat)
    for f in obj.data.polygons:f.use_smooth=True
rod('Pin stem',(-.64,.30,.575),(-.77,.34,1.75),.032,metal);ball('Enamel pin head',(-.77,.34,1.77),.23,red)
# Silver paper clip loosely holding the front photograph.
photo=bpy.data.objects.new('Postcard',None);bpy.context.collection.objects.link(photo);photo.location=(2.13,-1.65,.04);photo.rotation_euler=(0,0,math.radians(18))
def rect(name,width,height,z,mat,offset=0):
    vs=[(-width/2,-height/2+offset,z),(width/2,-height/2+offset,z),(width/2,height/2+offset,z),(-width/2,height/2+offset,z)]
    o=mesh(name,vs,[(0,1,2,3)],mat);uv=o.data.uv_layers.new()
    for k,xy in enumerate([(0,0),(1,0),(1,1),(0,1)]):uv.data[k].uv=xy
    o.parent=photo;return o
card=rect('Photo mount',2.30,2.05,0,paper);thick=card.modifiers.new('Paper thickness','SOLIDIFY');thick.thickness=.033
rect('Kyoto print',2.15,1.48,.007,matimage('Photo emulsion',bpy.data.images.load(str(out/'kyoto.jpg'))),.17)
f=bpy.data.curves.new('City caption','FONT');f.body='Kyoto, Japan';f.size=.19;f.space_character=1.04
o=bpy.data.objects.new('Caption on paper',f);bpy.context.collection.objects.link(o);o.parent=photo;o.location=(-.98,-.90,.012);f.materials.append(material('Ink',(.055,.075,.055)))
# A single bent wire, with a return loop on the face of the print.
points=[(-.05,-.58),(-.05,.22),(.00,.32),(.10,.34),(.18,.28),(.20,.17),(.20,-.64),(.16,-.74),(.08,-.77),(.00,-.72),(-.005,-.62),(-.005,-.12)]
curve=bpy.data.curves.new('Spring wire','CURVE');curve.dimensions='3D';curve.bevel_depth=.024;curve.bevel_resolution=4
spl=curve.splines.new('BEZIER');spl.bezier_points.add(len(points)-1)
for b,(x,y) in zip(spl.bezier_points,points):b.co=(x,y,0);b.handle_left_type=b.handle_right_type='AUTO'
clip=bpy.data.objects.new('Steel paperclip',curve);bpy.context.collection.objects.link(clip);clip.parent=photo;clip.location=(.77,.84,.04);clip.rotation_euler.z=-.18;curve.materials.append(metal)
bpy.ops.mesh.primitive_plane_add(size=200);ground=bpy.context.object;ground.name='Shadow receiving desk';ground.is_shadow_catcher=True
ground.data.materials.append(material('White plaster',(.85,.84,.8)))
def area(name,loc,power,size,target):
    bpy.ops.object.light_add(type='AREA',location=loc);o=bpy.context.object;o.name=name;o.data.energy=power;o.data.shape='DISK';o.data.size=size;o.rotation_euler=(Vector(target)-o.location).to_track_quat('-Z','Y').to_euler()
area('West window',(-5,-3,8),1050,3,(0,0,0));area('Bounce',(3,4,5),270,5,(0,0,.2))
bpy.ops.object.camera_add(location=(4.0,-8.4,7.8));cam=bpy.context.object;cam.rotation_euler=(Vector((0,-.1,.33))-cam.location).to_track_quat('-Z','Y').to_euler();cam.data.type='ORTHO';cam.data.ortho_scale=8.7;scene.camera=cam

# Render the same geometry at neighbouring camera angles for pointer parallax.
scene.render.image_settings.file_format='WEBP'
scene.render.image_settings.color_mode='RGBA'
scene.render.image_settings.quality=90
target=Vector((0,-.15,.35))
for index,angle in [(2,0),(1,-4),(3,4),(0,-8),(4,8)]:
    a=math.radians(angle)
    cam.location=(4*cos(a)+8.4*sin(a),4*sin(a)-8.4*cos(a),7.8)
    cam.rotation_euler=(target-cam.location).to_track_quat('-Z','Y').to_euler()
    scene.render.filepath=str(out/f'atlas-{index}.webp')
    bpy.ops.render.render(write_still=True)
