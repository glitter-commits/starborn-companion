#include "StellaAppearanceComponent.h"
#if WITH_DEV_AUTOMATION_TESTS
#include "Misc/AutomationTest.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/Texture2D.h"
#include "PhysicsEngine/PhysicsAsset.h"
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FStellaRules,"Starborn.Stella.Inventory",EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FStellaRules::RunTest(const FString& Parameters)
{
    FStellaInventory I;
    FStellaVariantRow R;
    R.Sign=TEXT("taurus");
    TestTrue(TEXT("Default"),I.Allows(R));
    R.UnlockCondition=EStellaUnlock::Bazaar;
    I.OwnedProductIDs.Add(TEXT("token-taurus"));
    TestFalse(TEXT("Coin alone"),I.Allows(R));
    I.bOwnsZodiacRobe=true;
    TestTrue(TEXT("Coin and robe"),I.Allows(R));
    I.OwnedProductIDs.Reset();
    TestFalse(TEXT("Robe alone"),I.Allows(R));
    R.UnlockCondition=EStellaUnlock::Zodiac;
    I.SunSign=TEXT("Aries");
    TestFalse(TEXT("Different Sun"),I.Allows(R));
    I.SunSign=TEXT("Taurus");
    TestTrue(TEXT("Matching Sun"),I.Allows(R));
    R.UnlockCondition=EStellaUnlock::Mars;
    for (int32 K=1; K<=4; ++K)
    {
        R.RequiredMilestones=K;
        I.CompletedMarsMilestones=K-1;
        TestFalse(TEXT("Pending milestone"),I.Allows(R));
        I.CompletedMarsMilestones=K;
        TestTrue(TEXT("Completed milestone"),I.Allows(R));
    }
    return true;
}
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FStellaContent,"Starborn.Stella.Assets",EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FStellaContent::RunTest(const FString& Parameters)
{
    auto* Body=LoadObject<USkeletalMesh>(nullptr,TEXT("/Game/Characters/Stella/SK_Stella_Body.SK_Stella_Body"));
    auto* Table=LoadObject<UDataTable>(nullptr,TEXT("/Game/Characters/Stella/DT_StellaVariants.DT_StellaVariants"));
    if (!TestNotNull(TEXT("Body"),Body) || !TestNotNull(TEXT("Catalogue"),Table)) return false;
    TestEqual(TEXT("Variants"),Table->GetRowNames().Num(),48);
    TestNotNull(TEXT("Body physics"),Body->GetPhysicsAsset());
    TSet<FSoftObjectPath> Paths;
    for (int32 I=1; I<=48; ++I)
    {
        const FName ID(*FString::Printf(TEXT("Stella_%02d"),I));
        const auto* R=Table->FindRow<FStellaVariantRow>(ID,TEXT("Stella asset validation"));
        if (!TestNotNull(ID.ToString(),R)) continue;
        TestTrue(TEXT("Variant key"),R->VariantID==ID);
        Paths.Add(R->HeadMesh.ToSoftObjectPath());
        auto* Mesh=R->HeadMesh.LoadSynchronous(); // Editor coverage only.
        if (!TestNotNull(R->HeadMesh.ToString(),Mesh)) continue;
        TestTrue(TEXT("One skeleton"),Body->GetSkeleton()==Mesh->GetSkeleton());
        TestTrue(TEXT("Facial shapes"),Mesh->GetMorphTargets().Num()>0);
        if (Mesh->GetRefSkeleton().GetRawBoneNum()>Body->GetRefSkeleton().GetRawBoneNum())
            TestNotNull(TEXT("Accessory physics"),Mesh->GetPhysicsAsset());
        if (!R->PatternTexture.IsNull()) TestNotNull(TEXT("Pattern"),R->PatternTexture.LoadSynchronous());
    }
    TestEqual(TEXT("Distinct mesh references"),Paths.Num(),48);
    return true;
}
#endif

#if WITH_DEV_AUTOMATION_TESTS
#include "StellaCharmComponent.h"
#include "Engine/StaticMesh.h"
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FStellaCharmRules,"Starborn.Stella.Charms",EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FStellaCharmRules::RunTest(const FString& Parameters)
{
    TestTrue(TEXT("Aries default"), UStellaCharmComponent::DefaultID(0)==FName(TEXT("0.0")));
    TestTrue(TEXT("Pisces default"), UStellaCharmComponent::DefaultID(11)==FName(TEXT("11.0")));
    TestTrue(TEXT("Unknown Rising"), UStellaCharmComponent::DefaultID(-1).IsNone());
    auto* Component=NewObject<UStellaCharmComponent>();
    Component->Catalogue=LoadObject<UDataTable>(nullptr,TEXT("/Game/Characters/Stella/DT_StellaCharms.DT_StellaCharms"));
    if (!TestNotNull(TEXT("Charm catalogue"),Component->Catalogue.Get())) return false;
    const auto Choices=Component->Choices();
    TestEqual(TEXT("Charm count"),Choices.Num(),36);
    TSet<FSoftObjectPath> Meshes;
    for (FName ID:Choices)
    {
        const auto* Row=Component->Lookup(ID);
        if (!TestNotNull(ID.ToString(),Row)) continue;
        Meshes.Add(Row->Mesh.ToSoftObjectPath());
        TestNotNull(ID.ToString(),Row->Mesh.LoadSynchronous());
    }
    TestEqual(TEXT("Separate static meshes"),Meshes.Num(),36);
    TestNull(TEXT("Invalid variant"),Component->Lookup(TEXT("1.3")));
    return true;
}
#endif

#if WITH_DEV_AUTOMATION_TESTS
IMPLEMENT_SIMPLE_AUTOMATION_TEST(FStellaFullRig,"Starborn.Stella.FullRig",EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)
bool FStellaFullRig::RunTest(const FString& Parameters)
{
    auto* Mesh=LoadObject<USkeletalMesh>(nullptr,TEXT("/Game/Characters/Stella/SK_Stella_Rigged.SK_Stella_Rigged"));
    if (!TestNotNull(TEXT("Imported full Stella"),Mesh)) return false;
    TestNotNull(TEXT("Skeleton"),Mesh->GetSkeleton());
    const auto& Ref=Mesh->GetRefSkeleton();
    for (const FName Bone : {FName(TEXT("hips")),FName(TEXT("neck")),FName(TEXT("head")),FName(TEXT("hand.R")),
        FName(TEXT("SleeveL0_1")),FName(TEXT("SleeveR3_3")),FName(TEXT("HairOuterL1")),FName(TEXT("Skirt7_3")),FName(TEXT("tail4"))})
        TestTrue(Bone.ToString(),Ref.FindBoneIndex(Bone)!=INDEX_NONE);
    for (const FName Morph : {FName(TEXT("Blink_L")),FName(TEXT("Blink_R")),FName(TEXT("Blink")),FName(TEXT("A")),
        FName(TEXT("I")),FName(TEXT("U")),FName(TEXT("E")),FName(TEXT("O"))})
        TestNotNull(Morph.ToString(),Mesh->FindMorphTarget(Morph));
    auto* Appearance=NewObject<UStellaAppearanceComponent>();
    Appearance->BindFullRig(nullptr);
    TestTrue(TEXT("Full rig mode"),Appearance->bFullRigPreview);
    TestFalse(TEXT("Do not attach a head to a full character"),Appearance->Preview(TEXT("Stella_01")));
    return true;
}
#endif
