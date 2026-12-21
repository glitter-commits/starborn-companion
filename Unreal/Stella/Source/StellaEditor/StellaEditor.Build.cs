using UnrealBuildTool;
public class StellaEditor : ModuleRules
{
    public StellaEditor(ReadOnlyTargetRules target) : base(target)
    {
        PCHUsage = PCHUsageMode.UseExplicitOrSharedPCHs;
        PrivateDependencyModuleNames.AddRange(new[] { "Core","CoreUObject","Engine","Stella","UnrealEd","AssetRegistry","AssetTools","AnimGraph","AnimGraphRuntime","BlueprintGraph","Kismet","KismetCompiler" });
    }
}
