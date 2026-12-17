// SPDX-License-Identifier: MIT
// Editor only. Menu actions never run automatically when a project opens.
#if UNITY_EDITOR
using System.IO;
using UnityEditor;
using UnityEngine;
using UnityEngine.Rendering;

namespace Mango.WebAgent.Editor
{
    internal static class MangoUnity
    {
        private const string Output = "Assets/MangoGenerated";
        private const string Menu = "Tools/Mango/";

        [MenuItem(Menu + "Import package...", false, 1)]
        private static void ImportPackage()
        {
            var path = EditorUtility.OpenFilePanel("Select a trusted Unity package", "", "unitypackage");
            if (string.IsNullOrEmpty(path)) return;
            AssetDatabase.ImportPackage(path, true);
        }

        private static string NextPath(string source, string extension)
        {
            if (!AssetDatabase.IsValidFolder(Output))
            {
                if (File.Exists(Output) || Directory.Exists(Output))
                    throw new IOException("Refresh the Assets folder and check " + Output);
                if (string.IsNullOrEmpty(AssetDatabase.CreateFolder("Assets", "MangoGenerated")))
                    throw new IOException("Could not create " + Output);
            }
            var name = Path.GetFileNameWithoutExtension(source);
            return AssetDatabase.GenerateUniqueAssetPath(Output + "/" + name + extension);
        }

        [MenuItem(Menu + "Create material from texture", true)]
        private static bool CanMakeMaterial()
        {
            var texture = Selection.activeObject as Texture2D;
            return texture != null && AssetImporter.GetAtPath(AssetDatabase.GetAssetPath(texture)) is TextureImporter;
        }

        [MenuItem(Menu + "Create material from texture", false, 12)]
        private static void MakeMaterial()
        {
            var texture = (Texture2D)Selection.activeObject;
            var source = AssetDatabase.GetAssetPath(texture);
            var importer = (TextureImporter)AssetImporter.GetAtPath(source);
            if (importer.textureType != TextureImporterType.Default || !importer.sRGBTexture)
            {
                EditorUtility.DisplayDialog("Mango", "Select a default sRGB colour texture.", "OK");
                return;
            }
            var pipeline = GraphicsSettings.currentRenderPipeline;
            var shader = pipeline == null ? Shader.Find("Standard") : pipeline.defaultShader;
            if (shader == null)
            {
                EditorUtility.DisplayDialog("Mango", "No default shader is available for this render pipeline.", "OK");
                return;
            }
            string path = NextPath(source, ".mat");
            var material = new Material(shader);
            string slot = material.HasProperty("_BaseMap") ? "_BaseMap" :
                material.HasProperty("_BaseColorMap") ? "_BaseColorMap" :
                material.HasProperty("_MainTex") ? "_MainTex" : null;
            if (slot == null)
            {
                Object.DestroyImmediate(material);
                EditorUtility.DisplayDialog("Mango", "The shader needs a colour texture property.", "OK");
                return;
            }
            material.SetTexture(slot, texture);
            AssetDatabase.CreateAsset(material, path);
            AssetDatabase.SaveAssets();
            Selection.activeObject = material;
            EditorGUIUtility.PingObject(material);
        }

        [MenuItem(Menu + "Create prefab from model", true)]
        private static bool CanMakePrefab()
        {
            var model = Selection.activeObject as GameObject;
            return model != null && AssetDatabase.IsMainAsset(model)
                && AssetImporter.GetAtPath(AssetDatabase.GetAssetPath(model)) is ModelImporter;
        }

        [MenuItem(Menu + "Create prefab from model", false, 13)]
        private static void MakePrefab()
        {
            var model = (GameObject)Selection.activeObject;
            var path = NextPath(AssetDatabase.GetAssetPath(model), ".prefab");
            var preview = UnityEditor.SceneManagement.EditorSceneManager.NewPreviewScene();
            try
            {
                var instance = (GameObject)PrefabUtility.InstantiatePrefab(model, preview);
                if (instance == null) throw new IOException("Mango could not instantiate the model.");
                var asset = PrefabUtility.SaveAsPrefabAsset(instance, path, out bool success);
                if (!success || asset == null) throw new IOException("Mango could not save " + path);
                Selection.activeObject = asset;
                EditorGUIUtility.PingObject(asset);
            }
            finally
            {
                UnityEditor.SceneManagement.EditorSceneManager.ClosePreviewScene(preview);
            }
        }
    }
}
#endif
