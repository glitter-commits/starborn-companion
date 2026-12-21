using UnrealBuildTool;
public class StellaEditorTarget : TargetRules
{
    public StellaEditorTarget(TargetInfo target) : base(target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.Latest;
        IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
        ExtraModuleNames.Add("Stella");
        ExtraModuleNames.Add("StellaEditor");
    }
}
