import bpy, sys, os

args = sys.argv[sys.argv.index('--') + 1:]
source, target, project = args[:3]
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)
bpy.ops.import_scene.gltf(filepath=source)
bpy.context.scene.unit_settings.system = 'METRIC'
bpy.context.scene.unit_settings.scale_length = 1
bpy.ops.wm.save_as_mainfile(filepath=project)

class ATELIER_OT_export(bpy.types.Operator):
    bl_idname = 'atelier.export_changes'
    bl_label = 'Guardar para Atelier'
    bl_description = 'Exportar geometría, materiales y propiedades para revisar los cambios en Atelier'
    def execute(self, context):
        try:
            bpy.ops.export_scene.gltf(filepath=target, export_format='GLB', export_extras=True, export_animations=False, export_skins=False, use_selection=False)
            bpy.ops.wm.save_as_mainfile(filepath=project)
            self.report({'INFO'}, 'Cambios guardados. En Atelier: Recuperar cambios de Blender.')
            return {'FINISHED'}
        except Exception as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}

class ATELIER_PT_bridge(bpy.types.Panel):
    bl_label = 'Atelier'
    bl_idname = 'ATELIER_PT_bridge'
    bl_space_type = 'VIEW_3D'
    bl_region_type = 'UI'
    bl_category = 'Atelier'
    def draw(self, context):
        self.layout.operator('atelier.export_changes', icon='EXPORT')
        self.layout.label(text='Volver a Atelier para revisar y aplicar.')

bpy.utils.register_class(ATELIER_OT_export)
bpy.utils.register_class(ATELIER_PT_bridge)
for screen in ([bpy.context.screen] if bpy.context.screen and not bpy.app.background else []):
    for area in screen.areas:
        if area.type == 'VIEW_3D':
            area.spaces.active.show_region_ui = True
            with bpy.context.temp_override(window=bpy.context.window, area=area, region=next(r for r in area.regions if r.type == 'WINDOW')):
                bpy.ops.view3d.view_all(center=False)

if '--atelier-test' in args:
    bpy.ops.atelier.export_changes()
